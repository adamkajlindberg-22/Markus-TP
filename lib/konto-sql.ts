import type { Koppling } from './hem-sql.ts'
import { andringar, slaIhop, type Andring, type Kontominne } from './konto.ts'

/**
 * Arbetar inloggad som en viss användare. Databasens behörighetsregler gäller då fullt ut, så en
 * miss i koden kan inte visa eller ändra någon annans uppgifter.
 */
async function som<T>(db: Koppling, id: string, arbete: () => Promise<T>): Promise<T> {
  await db.query('begin')
  try {
    await db.query('set local role authenticated')
    await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: id, role: 'authenticated' })])
    const svar = await arbete()
    await db.query('commit')
    return svar
  } catch (fel) {
    await db.query('rollback')
    throw fel
  }
}

const LAS_SQL = `
  select
    array(select l.slug from saved_listings s join listings l on l.id = s.listing_id
      where s.sparad is not null order by s.sparad desc) as saved,
    coalesce((select json_object_agg(l.slug, s.anteckning) from saved_listings s join listings l on l.id = s.listing_id
      where s.anteckning <> ''), '{}') as notes,
    array(select l.slug from swipes s join listings l on l.id = s.listing_id where s.gillar order by s.skapad) as liked,
    array(select l.slug from swipes s join listings l on l.id = s.listing_id where not s.gillar order by s.skapad) as nope,
    (select json_build_object('name', coalesce(p.namn, ''), 'rmin', p.onskemal -> 'rmin', 'max', p.onskemal -> 'max',
        'area', p.onskemal -> 'area', 'when', p.onskemal -> 'when', 'feats', p.onskemal -> 'feats')
      from profiles p where p.namn is not null or p.onskemal <> '{}') as prof,
    coalesce((select json_agg(filter order by skapad desc) from saved_searches), '[]') as searches`

const las = async (db: Koppling): Promise<Kontominne> => (await db.query(LAS_SQL)).rows[0]

const PROFIL_SQL = 'insert into profiles (id) values ($1) on conflict (id) do nothing'

async function skriv(db: Koppling, id: string, a: Andring) {
  switch (a.t) {
    case 'sparat':
      if (a.pa) {
        await db.query(
          `insert into saved_listings as s (user_id, listing_id, sparad)
           select $1, id, clock_timestamp() from listings where slug = $2
           on conflict (user_id, listing_id) do update set sparad = coalesce(s.sparad, excluded.sparad)`,
          [id, a.hem],
        )
        return
      }
      await db.query(
        `delete from saved_listings where user_id = $1 and anteckning = ''
         and listing_id = (select id from listings where slug = $2)`,
        [id, a.hem],
      )
      await db.query(
        'update saved_listings set sparad = null where user_id = $1 and listing_id = (select id from listings where slug = $2)',
        [id, a.hem],
      )
      return
    case 'anteckning':
      if (a.text) {
        await db.query(
          `insert into saved_listings (user_id, listing_id, anteckning) select $1, id, $3 from listings where slug = $2
           on conflict (user_id, listing_id) do update set anteckning = excluded.anteckning`,
          [id, a.hem, a.text],
        )
        return
      }
      await db.query(
        `delete from saved_listings where user_id = $1 and sparad is null
         and listing_id = (select id from listings where slug = $2)`,
        [id, a.hem],
      )
      await db.query(
        "update saved_listings set anteckning = '' where user_id = $1 and listing_id = (select id from listings where slug = $2)",
        [id, a.hem],
      )
      return
    case 'svep':
      if (a.d) {
        await db.query(
          `insert into swipes as s (user_id, listing_id, gillar, skapad)
           select $1, id, $3, clock_timestamp() from listings where slug = $2
           on conflict (user_id, listing_id) do update set gillar = excluded.gillar, skapad = excluded.skapad
           where s.gillar <> excluded.gillar`,
          [id, a.hem, a.d === 'y'],
        )
        return
      }
      await db.query('delete from swipes where user_id = $1 and listing_id = (select id from listings where slug = $2)', [
        id,
        a.hem,
      ])
      return
    case 'profil': {
      const { name, ...onskemal } = a.prof ?? {}
      await db.query('update profiles set namn = $2, onskemal = $3 where id = $1', [id, a.prof ? (name ?? '') : null, onskemal])
      return
    }
    case 'sokning': {
      const filter = { ...a.filter, s: '' }
      if (!a.pa) {
        await db.query('delete from saved_searches where user_id = $1 and filter = $2', [id, filter])
        return
      }
      await db.query(
        `insert into saved_searches (user_id, filter, skapad) select $1, $2, clock_timestamp()
         where (select count(*) from saved_searches where user_id = $1) < 100
         on conflict (user_id, filter) do nothing`,
        [id, filter],
      )
    }
  }
}

/** Sparar ändringarna och svarar med allt som finns på kontot. En tom lista hämtar bara. */
export const spara = (db: Koppling, id: string, lista: Andring[]) =>
  som(db, id, async () => {
    await db.query(PROFIL_SQL, [id])
    for (const a of lista) await skriv(db, id, a)
    return las(db)
  })

/** Lägger det som låg i webbläsaren till kontot. */
export const flytta = (db: Koppling, id: string, har: Kontominne) =>
  som(db, id, async () => {
    await db.query(PROFIL_SQL, [id])
    // Två enheter som loggar in samtidigt får vänta på varandra, annars kan den enas anteckning gå förlorad.
    await db.query('select 1 from profiles where id = $1 for update', [id])
    const konto = await las(db)
    const { minne, behollKontots } = slaIhop(konto, har)
    for (const a of andringar(konto, minne)) await skriv(db, id, a)
    return { minne: await las(db), behollKontots }
  })

const UPPGIFTER_SQL = `
  select
    (select namn from profiles) as namn,
    (select onskemal from profiles) as onskemal,
    coalesce((select json_agg(json_build_object('hem', l.titel, 'adress', l.slug, 'sparad', s.sparad, 'anteckning', s.anteckning) order by s.sparad)
      from saved_listings s join listings l on l.id = s.listing_id), '[]') as "sparadeHem",
    coalesce((select json_agg(json_build_object('hem', l.titel, 'adress', l.slug, 'gillar', s.gillar, 'tid', s.skapad) order by s.skapad)
      from swipes s join listings l on l.id = s.listing_id), '[]') as svep,
    coalesce((select json_agg(json_build_object('filter', filter, 'bevakning', bevakning, 'sparad', skapad) order by skapad)
      from saved_searches), '[]') as "sparadeSokningar",
    coalesce((select json_agg(a) from intern.mina_anmalningar() a), '[]') as "meddelandenTillMarkus"`

/** Allt som finns sparat om användaren, för nedladdning. */
export const uppgifter = (db: Koppling, id: string) => som(db, id, async () => (await db.query(UPPGIFTER_SQL)).rows[0])

export const raderaKonto = (db: Koppling, id: string) =>
  som(db, id, async () => {
    await db.query('select intern.radera_mitt_konto()')
  })
