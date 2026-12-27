import type { Koppling } from './hem-sql.ts'
import { Hamtfel, granska, skillnad, type Kallbild, type Kallhem, type Senast } from './hamtning.ts'
import { FALT, PLANRITNING, altText, skapaSlug, type Hemfalt } from './maklare.ts'
import { kolumner, skrivFalt } from './maklare-sql.ts'

type Sparad = { fil: string; bredd: number; hojd: number }
export type Kalla = {
  /** Läser alla hem hos Mäklarringen. Kastar Hamtfel om sidan inte går att läsa. */
  hamta: () => Promise<Kallhem[]>
  /** Kopierar en bild till vår egen lagring. Null om just den bilden är trasig. */
  spara: (hem: string, url: string) => Promise<Sparad | null>
  taBort: (filer: string[]) => Promise<void>
  varna: (fel: string) => Promise<void>
}
export type Resultat = { nya: number; andrade: number; saknade: number }
type Med = <T>(arbete: (db: Koppling) => Promise<T>) => Promise<T>

/** Efter så lång tid räknas en hämtning som inte har svarat som avbruten. */
export const HOGST_TID = '10 minutes'
const OVANTAT = 'Ett oväntat fel.'

/** Null om en annan hämtning redan pågår. Låset gör att två som startar samtidigt inte båda kommer igång. */
const borja = (db: Koppling) =>
  iTransaktion(db, async () => {
    await db.query("select pg_advisory_xact_lock(hashtext('hamtning'))")
    const { rows } = await db.query(
      `insert into hamtningar (start) select clock_timestamp()
       where not exists (select from hamtningar where slut is null and start > now() - interval '${HOGST_TID}') returning id`,
    )
    return (rows[0]?.id as string | undefined) ?? null
  })

async function iTransaktion<T>(db: Koppling, arbete: () => Promise<T>): Promise<T> {
  await db.query('begin')
  try {
    const svar = await arbete()
    await db.query('commit')
    return svar
  } catch (fel) {
    await db.query('rollback')
    throw fel
  }
}

type Kant = { id: string; kall_id: string; kalla: Senast | null; egna: string[]; bilder: number; slug: string }
type Plan = { id: string; hem: Kallhem; kant: Kant | null; falt: ReturnType<typeof skillnad>['falt']; bilder: (Kallbild & Sparad)[]; senast: Senast }

/**
 * Hämtar hemmen från Mäklarringen. Allt läses, kontrolleras och kopieras först. Databasen ändras sist, i ett
 * enda steg, så ett fel någonstans på vägen lämnar sidan precis som den var.
 */
export async function korHamtning(med: Med, kalla: Kalla): Promise<Resultat | { fel: string } | 'pagar'> {
  const nr = await med(borja)
  if (!nr) return 'pagar'
  const uppladdade: string[] = []
  try {
    const hem = await kalla.hamta()
    const kanda: Kant[] = await med(async (db) => (await db.query(KANDA_SQL)).rows)
    const synliga: string[] = await med(async (db) => (await db.query(SYNLIGA_SQL)).rows.map((r) => r.kall_id))
    const fel = granska(hem, synliga)
    if (fel) throw new Hamtfel(fel)

    const planer: Plan[] = []
    for (const h of hem) {
      const kant = kanda.find((k) => k.kall_id === h.kallId) ?? null
      const egna = kant ? FALT.filter((k) => kolumner(k).some((x) => kant.egna.includes(x))) : []
      const nytt = kant ? skillnad(h, kant.kalla, egna, { saknarBilder: kant.bilder === 0 }) : { falt: h.falt, bilder: h.bilder }
      const id = kant?.id ?? crypto.randomUUID()
      const bilder: Plan['bilder'] = []
      const trasiga: string[] = []
      for (const b of nytt.bilder) {
        const sparad = await kalla.spara(id, b.url)
        if (!sparad) trasiga.push(b.url)
        else {
          uppladdade.push(sparad.fil)
          bilder.push({ ...b, ...sparad })
        }
      }
      const senast = {
        falt: { ...kant?.kalla?.falt, ...h.falt },
        bilder: [...new Set([...(kant?.kalla?.bilder ?? []), ...h.bilder.map((b) => b.url)])].filter((url) => !trasiga.includes(url)),
      }
      planer.push({ id, hem: h, kant, falt: nytt.falt, bilder, senast })
    }
    return await med((db) => iTransaktion(db, () => skriv(db, nr, planer)))
  } catch (orsak) {
    const text = orsak instanceof Hamtfel ? orsak.message : OVANTAT
    if (!(orsak instanceof Hamtfel)) console.error('Hämtningen från Mäklarringen misslyckades', orsak)
    // Inget av det här får dölja det ursprungliga felet.
    await kalla.taBort(uppladdade).catch((fel) => console.error('Uppladdade bilder gick inte att ta bort', fel))
    await med((db) => misslyckades(db, nr, text, kalla.varna)).catch((fel) => console.error('Felet gick inte att spara eller mejla', fel))
    return { fel: text }
  }
}

const KANDA_SQL = `select l.id, l.kall_id, l.slug, l.kalla, l.egna, (select count(*)::int from listing_images i where i.listing_id = l.id) as bilder
  from listings l where l.kall_id is not null`
/** Hem som borde finnas hos källan. Sålda, dolda och redan saknade räknas inte. */
const SYNLIGA_SQL = "select kall_id from listings where kall_id is not null and publicerad is not null and status <> 'sald' and saknas_sedan is null"

async function skriv(db: Koppling, nr: string, planer: Plan[]): Promise<Resultat> {
  const upptagna: string[] = (await db.query('select slug from listings')).rows.map((r) => r.slug)
  const svar: Resultat = { nya: 0, andrade: 0, saknade: 0 }
  for (const p of planer) {
    const { titel, omrade = 'Ej angivet', boendeform = 'Ej angivet', status = 'snart', ...resten } = p.hem.falt
    if (!p.kant) {
      const slug = skapaSlug(titel!, upptagna)
      upptagna.push(slug)
      await db.query(
        `insert into listings (id, kall_id, annonslank, slug, titel, omrade, boendeform, status, ordning)
         values ($1, $2, $3, $4, $5, $6, $7, $8, (select coalesce(min(ordning), 1) - 1 from listings))`,
        [p.id, p.hem.kallId, p.hem.lank, slug, titel, omrade, boendeform, status],
      )
      await skrivFalt(db, p.id, { titel: titel!, ...resten })
    }
    const andrat = p.kant ? await skrivFalt(db, p.id, p.falt) : false
    for (const b of p.bilder) await laggTillBild(db, p.id, titel!, b)
    await db.query('update listings set kalla = $2, annonslank = $3, senast_synkad = now(), saknas_sedan = null, saknas_besvarad = null where id = $1', [
      p.id, JSON.stringify(p.senast), p.hem.lank,
    ])
    if (!p.kant) svar.nya++
    else if (andrat || p.bilder.length) svar.andrade++
  }
  const saknas = await db.query('update listings set saknas_sedan = now() where kall_id is not null and saknas_sedan is null and kall_id <> all ($1) returning id', [
    planer.map((p) => p.hem.kallId),
  ])
  svar.saknade = saknas.rows.length
  await db.query('update hamtningar set slut = clock_timestamp(), nya = $2, andrade = $3, saknade = $4 where id = $1', [nr, svar.nya, svar.andrade, svar.saknade])
  return svar
}

/** Ett foto saknar text tills mäklaren har valt rum, och syns därför inte än. En planritning beskriver sig själv. */
const laggTillBild = (db: Koppling, hem: string, titel: string, b: Kallbild & Sparad) => {
  const rum = b.typ === 'planritning' ? PLANRITNING : ''
  return db.query(
    `insert into listing_images (listing_id, typ, ordning, fil, alt_text, bredd, hojd, rum)
     values ($1, $2, (select coalesce(max(ordning), 0) + 1 from listing_images where listing_id = $1 and typ = $2), $3, $4, $5, $6, nullif($7, ''))`,
    [hem, b.typ, b.fil, altText(rum, '', titel), b.bredd, b.hojd, rum],
  )
}

/** Mejlar bara om det första felet i rad. Kom det mejlet inte fram provas det igen vid nästa fel. */
async function misslyckades(db: Koppling, nr: string, text: string, varna: Kalla['varna']) {
  await db.query('update hamtningar set slut = clock_timestamp(), fel = $2 where id = $1', [nr, text])
  const { rows } = await db.query(
    `select exists (select from hamtningar where varnad is not null and id >
       coalesce((select max(id) from hamtningar where slut is not null and fel is null), 0)) as redan`,
  )
  if (rows[0].redan) return
  await varna(text)
  await db.query('update hamtningar set varnad = now() where id = $1', [nr])
}

/** Var sjätte timme räcker. Efter ett fel provas det igen redan efter en timme. */
export const arDagsAttHamta = async (db: Koppling): Promise<boolean> =>
  (
    await db.query(
      `select not exists (select from hamtningar where start > now() - interval '1 hour'
         or (start > now() - interval '6 hours' and slut is not null and fel is null)) as ja`,
    )
  ).rows[0].ja
