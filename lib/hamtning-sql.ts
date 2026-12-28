import type { Koppling } from './hem-sql.ts'
import { Hamtfel, granska, skillnad, type Kallbild, type Kallhem, type Kallvisning, type Senast } from './hamtning.ts'
import { larma } from './larm.ts'
import { FALT, PLANRITNING, altText, skapaSlug, type Hemfalt } from './maklare.ts'
import { kolumner, lokalTid, skrivFalt } from './maklare-sql.ts'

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
/** Så många bilder läses på en gång. Fler skulle belasta Mäklarringens sida i onödan. */
const SAMTIDIGT = 4
const OVANTAT = 'Ett oväntat fel.'
export const AVBROTS = 'Hämtningen avbröts.'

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

type Kant = { id: string; kall_id: string; kalla: Senast | null; bilder: number }
type Plan = { id: string; hem: Kallhem; kant: Kant | null; bilder: (Kallbild & Sparad)[]; senast: Senast }

/**
 * Hämtar hemmen från Mäklarringen. Allt läses, kontrolleras och kopieras först. Databasen ändras sist, i ett
 * enda steg, så ett fel någonstans på vägen lämnar sidan precis som den var.
 */
export async function korHamtning(med: Med, kalla: Kalla): Promise<Resultat | { fel: string } | 'pagar'> {
  const nr = await med(borja)
  if (!nr) return 'pagar'
  await stangAvbrutna(med, kalla.varna)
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
      const nyaBilder = kant ? skillnad(h, kant.kalla, [], { saknarBilder: kant.bilder === 0 }).bilder : h.bilder
      const id = kant?.id ?? crypto.randomUUID()
      const bilder: Plan['bilder'] = []
      const trasiga: string[] = []
      for (let i = 0; i < nyaBilder.length; i += SAMTIDIGT) {
        const nu = nyaBilder.slice(i, i + SAMTIDIGT)
        // Alla får bli klara även om en går fel, så att inget laddas upp efter att det har städats.
        const svar = await Promise.allSettled(nu.map((b) => kalla.spara(id, b.url)))
        uppladdade.push(...svar.flatMap((x) => (x.status === 'fulfilled' && x.value ? [x.value.fil] : [])))
        for (const [nr, b] of nu.entries()) {
          const x = svar[nr]!
          if (x.status === 'rejected') throw x.reason
          if (x.value) bilder.push({ ...b, ...x.value })
          else trasiga.push(b.id)
        }
      }
      const senast = {
        falt: { ...kant?.kalla?.falt, ...h.falt },
        bilder: [...new Set([...(kant?.kalla?.bilder ?? []), ...h.bilder.map((b) => b.id)])].filter((nr) => !trasiga.includes(nr)),
        visningar: [...new Set([...(kant?.kalla?.visningar ?? []), ...h.visningar.map((v) => v.id)])],
      }
      planer.push({ id, hem: h, kant, bilder, senast })
    }
    return await med((db) => iTransaktion(db, () => skriv(db, nr, planer)))
  } catch (orsak) {
    const text = orsak instanceof Hamtfel ? orsak.message : OVANTAT
    if (!(orsak instanceof Hamtfel)) larma('Hämtningen från Mäklarringen misslyckades', orsak)
    // Inget av det här får dölja det ursprungliga felet.
    await kalla.taBort(uppladdade).catch((fel) => larma('Uppladdade bilder gick inte att ta bort', fel))
    await med((db) => misslyckades(db, nr, text, kalla.varna)).catch((fel) => larma('Felet gick inte att spara eller mejla', fel))
    return { fel: text }
  }
}

const KANDA_SQL = `select l.id, l.kall_id, l.kalla, (select count(*)::int from listing_images i where i.listing_id = l.id) as bilder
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
    // Raden låses och läses om här. Mäklaren kan ha sparat något medan bilderna kopierades, och det gäller före källan.
    const nu = (await db.query('select titel, egna from listings where id = $1 for no key update', [p.id])).rows[0] as { titel: string; egna: string[] }
    const egna = FALT.filter((k) => kolumner(k).some((x) => nu.egna.includes(x)))
    const nyaFalt = p.kant ? skillnad(p.hem, p.kant.kalla, egna).falt : {}
    const andrat = await skrivFalt(db, p.id, nyaFalt)
    for (const b of p.bilder) await laggTillBild(db, p.id, nyaFalt.titel ?? nu.titel, b)
    const nyaTider = await skrivVisningar(db, p.id, p.hem.visningar, p.kant?.kalla?.visningar ?? [])
    await db.query('update listings set kalla = $2, annonslank = $3, senast_synkad = now(), saknas_sedan = null, saknas_besvarad = null where id = $1', [
      p.id, JSON.stringify(p.senast), p.hem.lank,
    ])
    if (!p.kant) svar.nya++
    else if (andrat || p.bilder.length || nyaTider) svar.andrade++
  }
  const saknas = await db.query('update listings set saknas_sedan = now() where kall_id is not null and saknas_sedan is null and kall_id <> all ($1) returning id', [
    planer.map((p) => p.hem.kallId),
  ])
  svar.saknade = saknas.rows.length
  await db.query('update hamtningar set slut = clock_timestamp(), nya = $2, andrade = $3, saknade = $4 where id = $1', [nr, svar.nya, svar.andrade, svar.saknade])
  return svar
}

/**
 * En visning som mäklaren själv har lagt till eller ändrat tiden på har inget kall_id och rörs därför inte. En som
 * mäklaren har tagit bort kommer inte tillbaka, eftersom den finns bland de kända.
 *
 * En som försvinner hos källan döljs bara. Kommer den tillbaka gäller bokningarna och antalet platser fortfarande.
 */
async function skrivVisningar(db: Koppling, hem: string, hosKallan: Kallvisning[], kanda: string[]): Promise<boolean> {
  const mina = await db.query(
    `select to_char(start at time zone 'Europe/Stockholm', 'YYYY-MM-DD"T"HH24:MI') as start from viewings
     where listing_id = $1 and kall_id is null and dold is null`,
    [hem],
  )
  // Varje tid kan bara visas en gång, och mäklarens egen visning går före.
  const upptagna = new Set<string>(mina.rows.map((r) => r.start))
  const visningar = hosKallan.filter((v) => !upptagna.has(v.start) && upptagna.add(v.start))
  const lista = [hem, visningar.map((v) => v.id), visningar.map((v) => v.start), visningar.map((v) => v.slut)]
  const kalla = `(select id, start at time zone 'Europe/Stockholm' as start, slut at time zone 'Europe/Stockholm' as slut
    from unnest($2::text[], $3::timestamp[], $4::timestamp[]) u (id, start, slut)) ny`

  const dolda = await db.query(
    `update viewings v set dold = now() where listing_id = $1 and dold is null and kall_id is not null and kall_id <> all ($2)
       and (start > now() or exists (select from ${kalla} where ny.start = v.start)) returning id`,
    lista,
  )
  // Alla tider ändras på en gång, så att två visningar kan byta plats med varandra.
  const andrade = await db.query(
    `update viewings v set start = ny.start, slut = ny.slut, dold = null from ${kalla}
     where v.listing_id = $1 and v.kall_id = ny.id and (v.start, v.slut, v.dold) is distinct from (ny.start, ny.slut, null) returning v.id`,
    lista,
  )
  let andrat = dolda.rows.length + andrade.rows.length > 0
  for (const v of visningar.filter((x) => !kanda.includes(x.id))) {
    // Har källan tagit bort en visning och lagt upp den igen på samma tid gäller bokningarna den nya.
    const samma = await db.query(
      `update viewings set kall_id = $2, slut = ${lokalTid(4)}, dold = null where id =
         (select id from viewings where listing_id = $1 and dold is not null and start = ${lokalTid(3)} order by dold desc limit 1) returning id`,
      [hem, v.id, v.start, v.slut],
    )
    if (!samma.rows.length) {
      await db.query(`insert into viewings (listing_id, kall_id, start, slut) values ($1, $2, ${lokalTid(3)}, ${lokalTid(4)})`, [hem, v.id, v.start, v.slut])
    }
    andrat = true
  }
  return andrat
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

async function misslyckades(db: Koppling, nr: string, text: string, varna: Kalla['varna']) {
  await db.query('update hamtningar set slut = clock_timestamp(), fel = $2 where id = $1', [nr, text])
  await varnaForst(db, nr, text, varna)
}

/** Mejlar bara om det första felet i rad. Kom det mejlet inte fram provas det igen vid nästa fel. */
async function varnaForst(db: Koppling, nr: string, text: string, varna: Kalla['varna']) {
  const { rows } = await db.query(
    `select exists (select from hamtningar where (varnad is not null or id > $1 and slut is not null and fel is null) and id >
       coalesce((select max(id) from hamtningar where slut is not null and fel is null and id < $1), 0)) as redan`,
    [nr],
  )
  if (rows[0].redan) return
  await varna(text)
  await db.query('update hamtningar set varnad = now() where id = $1', [nr])
}

/** Startar servern om mitt i en hämtning hinner den aldrig säga att det gick fel. Då görs det här i stället. */
export async function stangAvbrutna(med: Med, varna: Kalla['varna']): Promise<void> {
  try {
    await med(async (db) => {
      const { rows } = await db.query(
        `update hamtningar set slut = clock_timestamp(), fel = $1 where slut is null and start < now() - interval '${HOGST_TID}' returning id`,
        [AVBROTS],
      )
      for (const { id } of rows) await varnaForst(db, id, AVBROTS, varna)
    })
  } catch (fel) {
    larma('En avbruten hämtning gick inte att avsluta', fel)
  }
}

/** Var sjätte timme räcker. Efter ett fel provas det igen redan efter en timme. */
export const arDagsAttHamta = async (db: Koppling): Promise<boolean> =>
  (
    await db.query(
      `select not exists (select from hamtningar where start > now() - interval '1 hour'
         or (start > now() - interval '6 hours' and slut is not null and fel is null)) as ja`,
    )
  ).rows[0].ja
