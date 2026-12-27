import { randomInt } from 'node:crypto'
import { iso, type Koppling } from './hem-sql.ts'

/**
 * Rum där två personer sveper var för sig. Ingen av dem har konto, så databasen kan inte själv avgöra vem som
 * frågar. Därför når bara servern rummen, och det enda som lämnas ut är det egna och det som båda gillar.
 */
export type Rum = {
  kod: string
  antal: 1 | 2
  /** Ger den här personen en egen ordning på hemmen. Den andras lämnas aldrig ut. */
  ordning: string
  giltigTill: string
  /** Mina egna svep, från hemmets adress till svar. */
  mina: Record<string, 'y' | 'n'>
  /** Hemmen som båda gillar, den senaste träffen först. */
  gemensamma: string[]
}
export type Rumsvar = { lage: 'med'; rum: Rum } | { lage: 'ledig' } | { lage: 'full' } | { lage: 'borta' }

/** Utan tecken som är lätta att blanda ihop. */
const TECKEN = 'abcdefghjkmnpqrstuvwxyz23456789'
export const KODEN = /^[a-z0-9]{12}$/

async function iEttSteg<T>(db: Koppling, arbete: () => Promise<T>): Promise<T> {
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

export const skapaRum = (db: Koppling, nyckel: string): Promise<string> =>
  iEttSteg(db, async () => {
    const kod = Array.from({ length: 12 }, () => TECKEN[randomInt(TECKEN.length)]).join('')
    await db.query(
      `with rum as (insert into swipe_rooms (kod) values ($1) returning id)
       insert into swipe_room_members (room_id, plats, nyckel) select id, 1, $2 from rum`,
      [kod, nyckel],
    )
    return kod
  })

const RUM_SQL = `
  select r.kod, ${iso('r.giltig_till')} as "giltigTill", m.id as jag, md5(m.id::text) as ordning,
    (select count(*)::int from swipe_room_members x where x.room_id = r.id) as antal,
    coalesce((select json_object_agg(l.slug, case when v.gillar then 'y' else 'n' end)
      from swipe_room_votes v join listings l on l.id = v.listing_id where v.member_id = m.id), '{}') as mina,
    array(
      select l.slug from swipe_room_votes jag
      join swipe_room_votes du on du.listing_id = jag.listing_id and du.member_id <> jag.member_id and du.gillar
      join swipe_room_members d on d.id = du.member_id and d.room_id = r.id
      join listings l on l.id = jag.listing_id and l.publicerad <= now() and l.status <> 'sald'
      where jag.member_id = m.id and jag.gillar
      order by greatest(jag.skapad, du.skapad) desc
    ) as gemensamma
  from swipe_rooms r left join swipe_room_members m on m.room_id = r.id and m.nyckel = $2
  where r.kod = $1 and r.giltig_till > now()`

/** Läser rummet för den som har kakan `nyckel`. Att titta räknas aldrig som att gå med. */
export async function oppnaRum(db: Koppling, kod: string, nyckel: string | null): Promise<Rumsvar> {
  const { rows } = await db.query(RUM_SQL, [kod, nyckel])
  if (!rows[0]) return { lage: 'borta' }
  const { jag, ...rum } = rows[0]
  if (jag) return { lage: 'med', rum }
  return { lage: rum.antal < 2 ? 'ledig' : 'full' }
}

export const gaMed = (db: Koppling, kod: string, nyckel: string): Promise<Rumsvar> =>
  iEttSteg(db, async () => {
    // Rummet är låst så länge, så att den lediga platsen bara går till en.
    await db.query('select 1 from swipe_rooms where kod = $1 for update', [kod])
    const nu = await oppnaRum(db, kod, nyckel)
    if (nu.lage !== 'ledig') return nu
    await db.query(
      `insert into swipe_room_members (room_id, plats, nyckel)
       select r.id, p, $2 from swipe_rooms r, generate_series(1, 2) p
       where r.kod = $1 and not exists (select from swipe_room_members m where m.room_id = r.id and m.plats = p) order by p limit 1`,
      [kod, nyckel],
    )
    return oppnaRum(db, kod, nyckel)
  })

/** Sparar ett svep, eller tar bort det med null. Svarar med rummet, så att en träff syns direkt. */
export async function svepaIRum(db: Koppling, kod: string, nyckel: string, hem: string, d: 'y' | 'n' | null): Promise<Rumsvar> {
  const nu = await oppnaRum(db, kod, nyckel)
  if (nu.lage !== 'med') return nu
  const jag = `(select m.id from swipe_room_members m join swipe_rooms r on r.id = m.room_id where r.kod = $1 and m.nyckel = $2)`
  if (d) {
    await db.query(
      `insert into swipe_room_votes as v (member_id, listing_id, gillar, skapad)
       select m.id, l.id, $4, clock_timestamp() from ${jag} m, listings l where l.slug = $3 and l.publicerad <= now()
       on conflict (member_id, listing_id) do update set gillar = excluded.gillar, skapad = excluded.skapad where v.gillar <> excluded.gillar`,
      [kod, nyckel, hem, d === 'y'],
    )
  } else {
    await db.query(`delete from swipe_room_votes where member_id = ${jag} and listing_id = (select id from listings where slug = $3)`, [kod, nyckel, hem])
  }
  return oppnaRum(db, kod, nyckel)
}

/** Lämnar rummet. Svepen följer med, och ett tomt rum försvinner. */
export const lamnaRum = (db: Koppling, kod: string, nyckel: string): Promise<void> =>
  iEttSteg(db, async () => {
    const { rows } = await db.query('select id from swipe_rooms where kod = $1 for update', [kod])
    if (!rows[0]) return
    await db.query('delete from swipe_room_members where room_id = $1 and nyckel = $2', [rows[0].id, nyckel])
    await db.query('delete from swipe_rooms r where id = $1 and not exists (select from swipe_room_members where room_id = r.id)', [rows[0].id])
  })

export const stadaRum = (db: Koppling) => db.query('delete from swipe_rooms where giltig_till <= now()')
