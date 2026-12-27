import { bevakningsbrev, varforPassar, type Bevakar, type Bevakningsbrev } from './bevakning.ts'
import type { Filter } from './filter.ts'
import { lasHem, type Koppling } from './hem-sql.ts'
import { tillKort } from './kort.ts'
import { lasFilter, lasProfil } from './minne.ts'
import { SAJT_URL } from './sajt.ts'
import { som } from './som.ts'
import type { HemKort } from './typer.ts'

export type Bevakningar = { smak: boolean; sokningar: Filter[] }
export type Bevakningsval = ({ filter: Filter } | { smak: true }) & { pa: boolean }

const PROFIL = 'insert into profiles (id) values ($1) on conflict (id) do nothing'

/** Slår på eller av en bevakning. Bara hem som publiceras från och med nu ger mejl. Falskt om kontot har för många sökningar. */
export const sattBevakning = (db: Koppling, id: string, val: Bevakningsval): Promise<boolean> =>
  som(db, id, async () => {
    await db.query(PROFIL, [id])
    if ('smak' in val) {
      await db.query('update profiles set bevaka_smak_fran = case when $2 then coalesce(bevaka_smak_fran, now()) end where id = $1', [id, val.pa])
      return true
    }
    const filter = { ...val.filter, s: '' }
    if (!val.pa) {
      await db.query('update saved_searches set bevakning = false, bevakad_fran = null where user_id = $1 and filter = $2', [id, filter])
      return true
    }
    // Sökningen kanske inte har hunnit till kontot än. Då sparas den här.
    const { rows } = await db.query(
      `insert into saved_searches as s (user_id, filter, bevakning, bevakad_fran) select $1, $2, true, now()
       where (select count(*) from saved_searches where user_id = $1 and filter <> $2) < 100
       on conflict (user_id, filter) do update set bevakning = true, bevakad_fran = coalesce(s.bevakad_fran, excluded.bevakad_fran)
       returning id`,
      [id, filter],
    )
    return rows.length > 0
  })

export const bevakningar = (db: Koppling, id: string): Promise<Bevakningar> =>
  som(db, id, async () => {
    const { rows } = await db.query(
      `select exists (select from profiles where bevaka_smak_fran is not null) as smak,
         coalesce((select json_agg(filter order by skapad desc) from saved_searches where bevakning), '[]') as sokningar`,
    )
    return { smak: rows[0].smak, sokningar: rows[0].sokningar.map(lasFilter) }
  })

/** Stänger av alla bevakningar för den som har länken. Går att göra om utan att något händer. */
export async function avregistrera(db: Koppling, nyckel: string): Promise<boolean> {
  const { rows } = await db.query(
    `with den as (update profiles set bevaka_smak_fran = null where avregistrering = $1 returning id),
       av as (update saved_searches set bevakning = false, bevakad_fran = null where user_id in (select id from den) and bevakning)
     select id from den`,
    [nyckel],
  )
  return rows.length > 0
}

/** Kastar ett Mejlfel när det inte är mottagaren det är fel på. */
export type SkickaBevakning = (till: string, brev: Bevakningsbrev) => Promise<void>

/** `tjansten` strular och inget skickades, eller så är det `oklart` om mejlet kom fram. */
export class Mejlfel extends Error {
  readonly art: 'tjansten' | 'oklart'
  constructor(art: 'tjansten' | 'oklart', orsak: unknown) {
    super(art === 'oklart' ? 'Mejlservern kvitterade inte, så mejlet kan ha kommit fram' : 'Mejltjänsten gick inte att nå', { cause: orsak })
    this.art = art
  }
}

/** Så länge har Markus på sig att ångra en publicering innan någon får mejl om den. */
const ANGERTID = "interval '15 minutes'"
const AKTUELLT = `l.publicerad <= now() - ${ANGERTID} and l.status <> 'sald'`

/** Efter ett fel väntar vi 5 minuter, sedan 10, 20 och så vidare, som mest 6 timmar. */
const DAGS = `(p.bevakning_fel = 0 or p.bevakning_forsokt < now() - least(interval '5 minutes' * 2 ^ least(p.bevakning_fel - 1, 10), interval '6 hours'))`

/** De som bevakar något, med hem som har kommit sedan dess och som de inte har fått mejl om. Den som väntat längst först. */
const MOTTAGARE = `
  select p.id from (
    select user_id, min(bevakad_fran) as fran from (
      select user_id, bevakad_fran from saved_searches where bevakning
      union all select id, bevaka_smak_fran from profiles where bevaka_smak_fran is not null
    ) x group by user_id
  ) b join profiles p on p.id = b.user_id
  where ${DAGS} and exists (select from listings l where ${AKTUELLT} and l.forst_publicerad > b.fran
    and not exists (select from watch_mails m where m.user_id = b.user_id and m.listing_id = l.id))
  order by p.bevakning_forsokt nulls first, p.id`

/** Så många mottagare i rad får det gå fel för innan vi tror att det är tjänsten som strular. */
const MAX_I_RAD = 3

/**
 * Mejlar nya hem till dem som bevakar. Alla träffar till en person samlas i ett mejl.
 *
 * Hemmen bockas av innan mejlet skickas, så att två servrar aldrig mejlar samma sak. Gick det säkert inte iväg
 * tas bocken bort och vi försöker igen senare. Är det oklart om mejlet kom fram får den sitta kvar: hellre ett
 * mejl för lite än samma mejl om och om igen.
 */
export async function skickaBevakningar(db: Koppling, skicka: SkickaBevakning) {
  const svar = { skickade: 0, fel: [] as unknown[] }
  const mottagare = (await db.query(MOTTAGARE)).rows
  if (!mottagare.length) return svar
  const hem = (await lasHem(db)).map(tillKort)
  let iRad = 0
  for (const { id } of mottagare) {
    try {
      if (await mejlaEn(db, id, hem, skicka)) svar.skickade++
      iRad = 0
    } catch (fel) {
      svar.fel.push(fel)
      if (fel instanceof Mejlfel || ++iRad === MAX_I_RAD) break
    }
  }
  return svar
}

const EN_SQL = `
  select u.email as epost, p.avregistrering as nyckel, p.onskemal, p.bevaka_smak_fran as "smakFran",
    coalesce((select json_agg(json_build_object('filter', s.filter, 'nya', array(
        select l.slug from listings l where ${AKTUELLT} and l.forst_publicerad > s.bevakad_fran)))
      from saved_searches s where s.user_id = p.id and s.bevakning), '[]') as sokningar,
    array(select l.slug from listings l where ${AKTUELLT} and l.forst_publicerad > p.bevaka_smak_fran) as "smakNya",
    array(select l.slug from swipes s join listings l on l.id = s.listing_id where s.user_id = p.id and s.gillar) as gillade,
    array(select l.slug from swipes s join listings l on l.id = s.listing_id where s.user_id = p.id and not s.gillar) as nej,
    array(select l.slug from watch_mails m join listings l on l.id = m.listing_id where m.user_id = p.id) as mejlade
  from profiles p join auth.users u on u.id = p.id
  where p.id = $1 and u.email_confirmed_at is not null`

type En = {
  epost: string
  nyckel: string
  onskemal: unknown
  sokningar: { filter: Record<string, unknown>; nya: string[] }[]
  smakNya: string[]
  smakFran: Date | null
  gillade: string[]
  nej: string[]
  mejlade: string[]
}

async function mejlaEn(db: Koppling, id: string, hem: HemKort[], skicka: SkickaBevakning): Promise<boolean> {
  const mejl = await bockaAv(db, id, hem)
  if (!mejl) return false
  try {
    await skicka(mejl.en.epost, bevakningsbrev(mejl.traffar, SAJT_URL, mejl.en.nyckel))
  } catch (fel) {
    if (!(fel instanceof Mejlfel && fel.art === 'oklart')) {
      await db.query('delete from watch_mails m using listings l where l.id = m.listing_id and m.user_id = $1 and l.slug = any ($2)', [id, slugs(mejl.traffar)])
    }
    await db.query('update profiles set bevakning_forsokt = now(), bevakning_fel = bevakning_fel + $2 where id = $1', [id, fel instanceof Mejlfel ? 0 : 1])
    throw fel
  }
  await db.query('update profiles set bevakning_forsokt = now(), bevakning_fel = 0 where id = $1', [id])
  await db.query('update saved_searches set senast_skickad = now() where user_id = $1 and bevakning', [id])
  return true
}

type Traff = ReturnType<typeof traffarFor>[number]
const slugs = (traffar: Traff[]) => traffar.map((t) => t.hem.slug)

/** Väljer ut hemmen och bockar av dem. Personens rad är låst så länge. */
async function bockaAv(db: Koppling, id: string, hem: HemKort[]): Promise<{ en: En; traffar: Traff[] } | null> {
  await db.query('begin')
  try {
    // Låset tas i en egen fråga, så att nästa fråga ser det som en annan server just har bockat av.
    const min = (await db.query('select from profiles where id = $1 for update skip locked', [id])).rows.length > 0
    const en = min ? ((await db.query(EN_SQL, [id])).rows[0] as En | undefined) : undefined
    const traffar = en ? traffarFor(en, hem) : []
    if (traffar.length) await db.query('insert into watch_mails (user_id, listing_id) select $1, id from listings where slug = any ($2)', [id, slugs(traffar)])
    await db.query('commit')
    return en && traffar.length ? { en, traffar } : null
  } catch (fel) {
    await db.query('rollback')
    throw fel
  }
}

function traffarFor(en: En, hem: HemKort[]) {
  const valj = (slugs: string[]) => hem.filter((h) => slugs.includes(h.slug))
  const smak: Bevakar['smak'] = en.smakFran && { gillade: valj(en.gillade), nej: valj(en.nej), profil: lasProfil(en.onskemal) }
  return hem
    // Har personen redan svept på hemmet är det inte nytt, vad svaret än blev.
    .filter((h) => ![en.mejlade, en.gillade, en.nej].some((x) => x.includes(h.slug)))
    .map((h) => ({
      hem: h,
      varfor: varforPassar(h, {
        sokningar: en.sokningar.filter((s) => s.nya.includes(h.slug)).map((s) => lasFilter(s.filter)),
        smak: en.smakNya.includes(h.slug) ? smak : null,
      }),
    }))
    .filter((t) => t.varfor.length > 0)
}
