import { after, afterEach, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { cp, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Client } from 'pg'
import { aterstall, kopiera, type Bildlager } from '../../scripts/kopior.ts'
import { fyllMedHem, tillfalligDatabas } from './stod.ts'

const EVA = '00000000-0000-4000-8000-00000000000a'
let fran: Awaited<ReturnType<typeof tillfalligDatabas>>
let mapp: string
let filer: Map<string, Buffer>
let hamtade: string[]
const lager: Bildlager = {
  hamta: async (namn) => (hamtade.push(namn), filer.get(namn) ?? null),
  lagg: async (namn, data) => void filer.set(namn, data),
}
const kopian = (namn: string, fil = '') => join(mapp, namn, fil)

before(async () => {
  fran = await tillfalligDatabas('kopia')
  const { db } = fran
  await fyllMedHem(db)
  await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1, 'eva@example.test', now())", [EVA])
  await db.query("insert into profiles (id, onskemal) values ($1, '{\"name\":\"Eva; -- \\\\N\"}')", [EVA])
  await db.query("insert into saved_listings (user_id, listing_id, sparad, anteckning) select $1, id, now(), E'Fin\\nutsikt\\t\\\\ ”å”' from listings limit 3", [EVA])
  await db.query("insert into leads (id, typ, namn, epost, meddelande, samtycke, user_id) values (gen_random_uuid(), 'fraga', 'Eva', 'eva@example.test', 'Hej', now(), $1)", [EVA])
  await db.query("update leads set status = 'klar'")
  await db.query('insert into listing_visits select id, current_date, 7 from listings')
  await db.query("insert into viewings (listing_id, start, slut) select id, now() + interval '1 day', now() + interval '25 hours' from listings limit 2")
  await db.query("insert into intern.forsok (nyckel, start) values ('nagon', now())")
  await db.query("update listing_images set fil = '/bilder/egna/' || listing_id || '/' || id || '.webp' where typ = 'planritning'")
})
after(() => fran.stang())
beforeEach(async () => {
  mapp = await mkdtemp(join(tmpdir(), 'kopia-'))
  hamtade = []
  const { rows } = await fran.db.query("select substr(fil, 14) as namn from listing_images where fil like '/bilder/egna/%'")
  filer = new Map(rows.map(({ namn }) => [namn, Buffer.from(`bild ${namn}`)]))
})
afterEach(() => rm(mapp, { recursive: true }))

/** Allt innehåll i alla tabeller, så att en ny tabell aldrig kan glömmas i kopian utan att testet märker det. */
async function allt(db: Client) {
  const { rows } = await db.query(
    `select format('%I.%I', schemaname, tablename) as t from pg_tables
     where schemaname in ('public', 'intern') or (schemaname, tablename) = ('auth', 'users') order by 1`,
  )
  const ut: Record<string, unknown[]> = {}
  for (const { t } of rows) ut[t] = (await db.query(`select to_jsonb(x) as rad from ${t} x order by to_jsonb(x)::text`)).rows.map((r) => r.rad)
  return ut
}

async function iNyDatabas(arbete: (till: Client) => Promise<void>) {
  const till = await tillfalligDatabas('ater')
  try {
    await arbete(till.db)
  } finally {
    await till.stang()
  }
}

test('en återställd kopia innehåller allt: konton, sparat, anmälningar, hem, besök och bilder', async () => {
  const { namn, rader, bilder } = await kopiera(fran.db, lager, mapp)
  assert.ok(rader > 150 && bilder === 12, `${rader} rader och ${bilder} bilder`)
  const bilderna = filer
  filer = new Map()
  await iNyDatabas(async (till) => {
    assert.deepEqual(await aterstall(till, lager, kopian(namn)), { rader, bilder })
    const vantat = await allt(fran.db)
    // Kontrollvärden från nätadresser ska inte ligga kvar i en kopia.
    assert.equal(vantat['intern.forsok']!.length, 1)
    assert.deepEqual(await allt(till), { ...vantat, 'intern.forsok': [] })
    assert.deepEqual([...filer].sort(), [...bilderna].sort())
    // Reglerna gäller igen efteråt.
    await assert.rejects(till.query("insert into profiles (id) values ('00000000-0000-4000-8000-0000000000ff')"), /foreign key/)
  })
})

test('kopian kan bara läsas av den som gjorde den', async () => {
  const { namn } = await kopiera(fran.db, lager, mapp)
  const rattighet = async (fil: string) => ((await stat(fil)).mode & 0o777).toString(8)
  assert.equal(await rattighet(kopian(namn)), '700')
  assert.equal(await rattighet(kopian(namn, 'databas.sql')), '600')
})

test('nästa kopia hämtar bara nya bilder', async () => {
  await kopiera(fran.db, lager, mapp)
  hamtade = []
  await kopiera(fran.db, lager, mapp)
  assert.deepEqual(hamtade, [])
})

test('en delad bild som har skadats hämtas på nytt i stället för att följa med in i nästa kopia', async () => {
  const { namn } = await kopiera(fran.db, lager, mapp)
  const bild = JSON.parse(await readFile(kopian(namn, 'innehall.json'), 'utf8')).bilder[0].namn
  await writeFile(join(mapp, 'bilder', bild), 'trasig')
  hamtade = []
  await kopiera(fran.db, lager, mapp)
  assert.deepEqual(hamtade, [bild])
  assert.deepEqual(await readFile(join(mapp, 'bilder', bild)), filer.get(bild))
})

test('en äldre kopia som inte går att läsa stoppar inte den nya och tas bort i tid', async () => {
  const dagar = (n: number) => new Date(Date.now() - n * 864e5)
  const [gammal, trasig] = [await kopiera(fran.db, lager, mapp, dagar(31)), await kopiera(fran.db, lager, mapp, dagar(2))]
  for (const { namn } of [gammal, trasig]) await writeFile(kopian(namn, 'innehall.json'), '{')
  const ny = await kopiera(fran.db, lager, mapp)
  assert.deepEqual(ny.trasiga, [trasig.namn])
  assert.deepEqual((await readdir(mapp)).sort(), [trasig.namn, ny.namn, 'bilder'].sort())
})

test('kopior äldre än 30 dagar tas bort, tillsammans med bilder som ingen kopia behöver', async () => {
  const gammal = await kopiera(fran.db, lager, mapp, new Date(Date.now() - 31 * 864e5))
  const lista = JSON.parse(await readFile(kopian(gammal.namn, 'innehall.json'), 'utf8'))
  await writeFile(join(mapp, 'bilder', 'borttagen.webp'), 'x')
  lista.bilder.push({ namn: 'borttagen.webp', sha256: '' })
  await writeFile(kopian(gammal.namn, 'innehall.json'), JSON.stringify(lista))
  await writeFile(join(mapp, 'min egen fil.txt'), 'rör inte')
  const ny = await kopiera(fran.db, lager, mapp)
  assert.deepEqual(new Set(await readdir(mapp)), new Set([ny.namn, 'bilder', 'min egen fil.txt']))
  assert.ok(!(await readdir(join(mapp, 'bilder'))).includes('borttagen.webp'))
})

test('saknas en bild avbryts kopian och inget halvfärdigt ligger kvar', async () => {
  filer.delete([...filer.keys()][0]!)
  await assert.rejects(kopiera(fran.db, lager, mapp), /Bilden .* gick inte att hämta/)
  assert.deepEqual((await readdir(mapp)).filter((f) => f !== 'bilder'), [])
})

test('en skadad kopia, fel databas eller en databas med innehåll stoppas innan något ändras', async () => {
  const { namn } = await kopiera(fran.db, lager, mapp)
  await assert.rejects(aterstall(fran.db, lager, kopian(namn)), /inte tom/)
  await iNyDatabas(async (till) => {
    const tom = await allt(till)
    const skadad = async (gor: (dit: string) => Promise<unknown>, fel: RegExp) => {
      await rm(join(mapp, 'skadad'), { recursive: true, force: true })
      await cp(kopian(namn), join(mapp, 'skadad'), { recursive: true })
      await gor(join(mapp, 'skadad'))
      filer = new Map()
      await assert.rejects(aterstall(till, lager, join(mapp, 'skadad')), fel)
      assert.deepEqual([await allt(till), filer.size], [tom, 0])
    }
    await skadad((d) => writeFile(join(d, 'databas.sql'), 'delete from listings;'), /databas\.sql är skadad/)
    await skadad((d) => rm(join(d, 'innehall.json')), /ENOENT/)
    const bild = join(mapp, 'bilder', JSON.parse(await readFile(kopian(namn, 'innehall.json'), 'utf8')).bilder[0].namn)
    const hel = await readFile(bild)
    await skadad(() => writeFile(bild, 'trasig'), /Bilden .* är skadad/)
    await writeFile(bild, hel)
    await till.query('alter table leads add column ny text')
    const { rows } = await till.query('select 1 from leads')
    assert.equal(rows.length, 0)
    await assert.rejects(aterstall(till, lager, kopian(namn)), /tabeller.*leads\.ny/s)
  })
})
