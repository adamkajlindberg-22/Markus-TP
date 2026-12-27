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

/** Slår på eller av en bevakning. Bara hem som publiceras från och med nu ger mejl. */
export const sattBevakning = (db: Koppling, id: string, val: Bevakningsval): Promise<void> =>
  som(db, id, async () => {
    await db.query(PROFIL, [id])
    if ('smak' in val) {
      await db.query('update profiles set bevaka_smak_fran = case when $2 then coalesce(bevaka_smak_fran, now()) end where id = $1', [id, val.pa])
      return
    }
    const filter = { ...val.filter, s: '' }
    if (!val.pa) {
      await db.query('update saved_searches set bevakning = false, bevakad_fran = null where user_id = $1 and filter = $2', [id, filter])
      return
    }
    // Sökningen kanske inte har hunnit till kontot än. Då sparas den här.
    await db.query(
      `insert into saved_searches as s (user_id, filter, bevakning, bevakad_fran) select $1, $2, true, now()
       where (select count(*) from saved_searches where user_id = $1 and filter <> $2) < 100
       on conflict (user_id, filter) do update set bevakning = true, bevakad_fran = coalesce(s.bevakad_fran, excluded.bevakad_fran)`,
      [id, filter],
    )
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

export type SkickaBevakning = (till: string, brev: Bevakningsbrev) => Promise<void>

/** Så länge har Markus på sig att ångra en publicering innan någon får mejl om den. */
const ANGERTID = "interval '15 minutes'"
const AKTUELLT = `l.publicerad <= now() - ${ANGERTID} and l.status <> 'sald'`

/** De som bevakar något, med hem som har kommit sedan dess och som de inte har fått mejl om. */
const MOTTAGARE = `
  select b.user_id as id from (
    select user_id, min(bevakad_fran) as fran from (
      select user_id, bevakad_fran from saved_searches where bevakning
      union all select id, bevaka_smak_fran from profiles where bevaka_smak_fran is not null
    ) x group by user_id
  ) b
  where exists (select from listings l where ${AKTUELLT} and l.publicerad > b.fran
    and not exists (select from watch_mails m where m.user_id = b.user_id and m.listing_id = l.id))`

/**
 * Mejlar nya hem till dem som bevakar. Alla träffar till en person samlas i ett mejl. Raden om att mejlet är
 * skickat och själva mejlet hör ihop: går det inte att skicka försöker vi igen nästa gång, och är raden skriven
 * skickas aldrig ett till. Personens rad är låst så länge, så att två servrar inte mejlar samma sak.
 */
export async function skickaBevakningar(db: Koppling, skicka: SkickaBevakning) {
  const svar = { skickade: 0, fel: [] as unknown[] }
  const mottagare = (await db.query(MOTTAGARE)).rows
  if (!mottagare.length) return svar
  const hem = (await lasHem(db)).map(tillKort)
  for (const { id } of mottagare) {
    try {
      if (await mejlaEn(db, id, hem, skicka)) svar.skickade++
    } catch (fel) {
      // Efter tre fel i samma omgång är det mejltjänsten som strular, och då får resten vänta.
      if (svar.fel.push(fel) === 3) break
    }
  }
  return svar
}

const EN_SQL = `
  select u.email as epost, p.avregistrering as nyckel, p.onskemal, p.bevaka_smak_fran as "smakFran",
    coalesce((select json_agg(json_build_object('filter', s.filter, 'nya', array(
        select l.slug from listings l where ${AKTUELLT} and l.publicerad > s.bevakad_fran)))
      from saved_searches s where s.user_id = p.id and s.bevakning), '[]') as sokningar,
    array(select l.slug from listings l where ${AKTUELLT} and l.publicerad > p.bevaka_smak_fran) as "smakNya",
    array(select l.slug from swipes s join listings l on l.id = s.listing_id where s.user_id = p.id and s.gillar) as gillade,
    array(select l.slug from swipes s join listings l on l.id = s.listing_id where s.user_id = p.id and not s.gillar) as nej,
    array(select l.slug from watch_mails m join listings l on l.id = m.listing_id where m.user_id = p.id) as mejlade
  from profiles p join auth.users u on u.id = p.id
  where p.id = $1 and u.email_confirmed_at is not null
  for update of p skip locked`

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
  await db.query('begin')
  try {
    const en = (await db.query(EN_SQL, [id])).rows[0] as En | undefined
    const traffar = en ? traffarFor(en, hem) : []
    if (en && traffar.length) {
      await db.query('insert into watch_mails (user_id, listing_id) select $1, id from listings where slug = any ($2)', [id, traffar.map((t) => t.hem.slug)])
      await db.query('update saved_searches set senast_skickad = now() where user_id = $1 and bevakning', [id])
      await skicka(en.epost, bevakningsbrev(traffar, SAJT_URL, en.nyckel))
    }
    await db.query('commit')
    return traffar.length > 0
  } catch (fel) {
    await db.query('rollback')
    throw fel
  }
}

function traffarFor(en: En, hem: HemKort[]) {
  const valj = (slugs: string[]) => hem.filter((h) => slugs.includes(h.slug))
  const smak: Bevakar['smak'] = en.smakFran && { gillade: valj(en.gillade), nej: valj(en.nej), profil: lasProfil(en.onskemal) }
  return hem
    .filter((h) => !en.mejlade.includes(h.slug))
    .map((h) => ({
      hem: h,
      varfor: varforPassar(h, {
        sokningar: en.sokningar.filter((s) => s.nya.includes(h.slug)).map((s) => lasFilter(s.filter)),
        smak: en.smakNya.includes(h.slug) ? smak : null,
      }),
    }))
    .filter((t) => t.varfor.length > 0)
}
