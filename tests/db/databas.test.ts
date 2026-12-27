import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { Client } from 'pg'
import { importera, lasDatafiler, migrera, type Datafiler } from '../../scripts/databas.ts'
import { lasHem, lasHus } from '../../lib/hem-sql.ts'

const BAS = process.env.TEST_DATABASE_URL ?? 'postgresql://postgres@127.0.0.1:54329/markus'
const NAMN = `test_${process.pid}`
const original = await lasDatafiler()

let admin: Client
let db: Client

const kopia = (): Datafiler => structuredClone(original)
const antal = async (tabell: string) => Number((await db.query(`select count(*) from ${tabell}`)).rows[0].count)

/** Kör frågan som en vanlig besökare och återställer rollen efteråt. */
const som = async (roll: 'anon' | 'authenticated', sql: string) => {
  await db.query('begin')
  try {
    await db.query(`set local role ${roll}`)
    return (await db.query(sql)).rows
  } finally {
    await db.query('rollback')
  }
}

before(async () => {
  admin = new Client({ connectionString: BAS })
  await admin.connect()
  await admin.query(`create database ${NAMN}`)
  const url = new URL(BAS)
  url.pathname = `/${NAMN}`
  db = new Client({ connectionString: url.href })
  await db.connect()
  await migrera(db, { lokalaRoller: true })
})

after(async () => {
  await db?.end()
  await admin?.query(`drop database if exists ${NAMN}`)
  await admin?.end()
})

beforeEach(async () => {
  await db.query('truncate listings, buildings cascade')
  await importera(db, kopia())
})

test('importen lägger in 19 hem, 78 bilder och 9 hus', async () => {
  assert.equal(await antal('listings'), 19)
  assert.equal(await antal('listing_images'), 78)
  assert.equal(await antal('buildings'), 9)
})

test('importen kan köras igen utan dubbletter, och hemmen behåller sina id', async () => {
  const bild = async () => [
    (await db.query('select id, slug from listings order by slug')).rows,
    await antal('listing_images'),
    await antal('listing_features'),
    await antal('buildings'),
  ]
  const fore = await bild()
  await importera(db, kopia())
  assert.deepEqual(await bild(), fore)
})

test('ett ändrat pris i datafilen uppdaterar hemmet', async () => {
  const d = kopia()
  d.hem.hem.find((h) => h.slug === 'stationsvagen-12')!.pris = 4_900_000
  await importera(db, d)
  const { rows } = await db.query(`select pris from listings where slug = 'stationsvagen-12'`)
  assert.equal(rows[0].pris, 4_900_000)
})

test('en bild och en egenskap som tas bort ur datafilen försvinner', async () => {
  const d = kopia()
  const h = d.hem.hem.find((x) => x.slug === 'boulevarden-51')!
  h.bilder.pop()
  h.egenskaper = []
  await importera(db, d)
  const hem = (await lasHem(db)).find((x) => x.slug === 'boulevarden-51')!
  assert.equal(hem.foton.length, 3)
  assert.deepEqual(hem.egenskaper, [])
})

test('ett hem som saknas i datafilen ligger kvar', async () => {
  const d = kopia()
  d.hem.hem = d.hem.hem.slice(1)
  await importera(db, d)
  assert.equal(await antal('listings'), 19)
})

test('en import som misslyckas ändrar ingenting', async () => {
  const d = kopia()
  d.hem.hem[0]!.pris = 1
  d.hem.hem.at(-1)!.status = 'såld' as never
  await assert.rejects(importera(db, d))
  const { rows } = await db.query('select count(*) from listings where pris = 1')
  assert.equal(Number(rows[0].count), 0)
})

test('ett avpublicerat hem publiceras inte igen av importen', async () => {
  await db.query(`update listings set publicerad = null where slug = 'boulevarden-51'`)
  await importera(db, kopia())
  assert.equal((await lasHem(db)).some((h) => h.slug === 'boulevarden-51'), false)
})

test('alla tabeller har radbaserad behörighet påslagen', async () => {
  const { rows } = await db.query(
    `select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p') and not relrowsecurity`,
  )
  assert.deepEqual(rows, [])
})

for (const roll of ['anon', 'authenticated'] as const) {
  test(`${roll} ser inget av ett opublicerat hem`, async () => {
    await db.query(`update listings set publicerad = null where slug = 'boulevarden-51'`)
    assert.equal((await som(roll, 'select 1 from listings')).length, 18)
    assert.equal((await som(roll, `select 1 from listing_images where fil like '%boulevarden-51%'`)).length, 0)
    assert.equal((await som(roll, 'select 1 from listing_images')).length, 74)
    assert.equal((await som(roll, `select 1 from buildings where slug = 'boulevarden-51'`)).length, 0)
  })

  test(`${roll} ser inte ett hem som publiceras först senare`, async () => {
    await db.query(`update listings set publicerad = now() + interval '1 day' where slug = 'boulevarden-51'`)
    assert.equal((await som(roll, 'select 1 from listings')).length, 18)
  })

  for (const tabell of ['listings', 'listing_images', 'listing_features', 'buildings']) {
    test(`${roll} får inte ändra i ${tabell}`, async () => {
      for (const sql of [`delete from ${tabell}`, `insert into ${tabell} default values`, `truncate ${tabell} cascade`]) {
        await assert.rejects(som(roll, sql), { code: '42501' })
      }
    })
  }
}

test('sidan läser hemmen med samma uppgifter som i datafilen', async () => {
  const hem = await lasHem(db)
  assert.equal(hem.length, 19)
  assert.equal(hem[0]!.slug, 'boulevarden-21-fyra')
  for (const kalla of original.hem.hem) {
    const h = hem.find((x) => x.slug === kalla.slug)!
    assert.equal(h.pris, kalla.pris)
    assert.equal(h.boarea, kalla.boarea)
    assert.equal(h.rum, kalla.rum)
    assert.equal(h.avgift, kalla.avgift)
    assert.equal(h.drift, kalla.drift)
    assert.equal(h.hus, kalla.hus)
    assert.deepEqual(h.beskrivning, kalla.beskrivning)
    assert.deepEqual(h.hojdpunkter, kalla.hojdpunkter)
    assert.deepEqual(h.egenskaper, kalla.egenskaper)
    assert.deepEqual([...h.foton, ...(h.planritning ? [h.planritning] : [])], kalla.bilder)
    assert.equal(h.synkad, '2026-12-27')
  }
})

test('ett hem utan foton visar planritningen som huvudbild', async () => {
  const h = (await lasHem(db)).find((x) => x.slug === 'vintergaloppsgatan-9')!
  assert.equal(h.bild?.typ, 'planritning')
})

test('sidan läser husen i kartans ordning', async () => {
  const hus = await lasHus(db)
  assert.deepEqual(hus.map((h) => h.slug), original.hus.hus.map((h) => h.slug))
  assert.equal(hus.find((h) => h.slug === 'vinnarcirkeln-15')!.lageUngefarligt, true)
})
