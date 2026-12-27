import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Client } from 'pg'
import { doldaHem, mina, raderaDolt, sparaDolt } from '../../lib/ej-annonserade-sql.ts'
import { ordnaBilder, sparaBild, sparaPunkt } from '../../lib/maklare-sql.ts'
import { lasHem } from '../../lib/hem-sql.ts'
import { fyllMedHem, tillfalligDatabas } from './stod.ts'

const EVA = '00000000-0000-4000-8000-00000000000a'
const MARKUS = '00000000-0000-4000-8000-00000000000c'
const VILLAN = { egetNamn: 'Hemliga gatan 7', omrade: 'Täljö', boendeform: 'Villa', rum: 5, boarea: 142, prisFran: 7_500_000, godkant: true, synlig: true }

let db: Client
let stang: () => Promise<void>

before(async () => {
  ;({ db, stang } = await tillfalligDatabas('dolda'))
  await fyllMedHem(db)
  for (const [id, roll] of [[EVA, 'besokare'], [MARKUS, 'agent']]) {
    await db.query('insert into auth.users values ($1, $2, now())', [id, `${roll}@example.test`])
    await db.query('insert into profiles (id, roll) values ($1, $2)', [id, roll])
  }
})
after(() => stang?.())
beforeEach(() => db.query('delete from unlisted_homes; update listing_images set plan_x = null, plan_y = null'))

async function direkt(vem: string | null, sql: string) {
  await db.query('begin')
  try {
    await db.query(`set local role ${vem ? 'authenticated' : 'anon'}`)
    await db.query("select set_config('request.jwt.claims', $1, true)", [vem ? JSON.stringify({ sub: vem }) : ''])
    return (await db.query(sql)).rows
  } finally {
    await db.query('rollback')
  }
}

test('besökaren får område, storlek och prisnivå, och aldrig Markus eget namn på hemmet', async () => {
  const id = await sparaDolt(db, MARKUS, VILLAN)
  assert.deepEqual(await doldaHem(db), [{ id, omrade: 'Täljö', boendeform: 'Villa', rum: 5, boarea: 142, prisFran: 7_500_000 }])
  for (const vem of [null, EVA]) assert.ok(!JSON.stringify(await direkt(vem, 'select * from unlisted_homes')).includes('Hemliga'))
  await assert.rejects(direkt(null, 'select * from unlisted_home_notes'), /permission denied/)
  assert.deepEqual(await direkt(EVA, 'select * from unlisted_home_notes'), [])
  assert.equal((await mina(db, MARKUS))[0]!.egetNamn, 'Hemliga gatan 7')
  assert.deepEqual(await mina(db, EVA), [])
})

test('ett hem som inte visas, eller saknar säljarens ja, finns inte för besökaren', async () => {
  await sparaDolt(db, MARKUS, { ...VILLAN, synlig: false })
  assert.deepEqual(await doldaHem(db), [])
  assert.deepEqual(await direkt(EVA, 'select * from unlisted_homes'), [])
  await assert.rejects(sparaDolt(db, MARKUS, { ...VILLAN, godkant: false }), /check constraint/)
})

test('databasen tar varken emot en adress eller ett exakt pris', async () => {
  await assert.rejects(sparaDolt(db, MARKUS, { ...VILLAN, omrade: 'Täljö ringväg 47' }), /check constraint/)
  await assert.rejects(sparaDolt(db, MARKUS, { ...VILLAN, prisFran: 7_850_000 }), /check constraint/)
})

test('bara mäklaren kan lägga till, ändra och ta bort', async () => {
  await assert.rejects(sparaDolt(db, EVA, VILLAN), /row-level security/)
  const id = (await sparaDolt(db, MARKUS, VILLAN))!
  assert.equal(await sparaDolt(db, EVA, { ...VILLAN, omrade: 'Annat' }, id), null)
  assert.equal(await raderaDolt(db, EVA, id), false)
  assert.equal(await sparaDolt(db, MARKUS, { ...VILLAN, rum: 6 }, id), id)
  assert.equal((await doldaHem(db))[0]!.rum, 6)
  assert.equal(await raderaDolt(db, MARKUS, id), true)
  assert.deepEqual(await mina(db, MARKUS), [])
})

test('tiden för säljarens godkännande sparas och ändras inte när annat ändras', async () => {
  const id = (await sparaDolt(db, MARKUS, VILLAN))!
  await db.query("update unlisted_homes set saljaren_godkant = '2026-12-01T12:00:00Z'")
  await sparaDolt(db, MARKUS, { ...VILLAN, rum: 4 }, id)
  assert.equal((await mina(db, MARKUS))[0]!.godkant, '2026-12-01T12:00:00.000Z')
  await sparaDolt(db, MARKUS, { ...VILLAN, godkant: false, synlig: false }, id)
  assert.equal((await mina(db, MARKUS))[0]!.godkant, null)
})

const bilder = async (typ: string) =>
  (await db.query("select i.id from listing_images i join listings l on l.id = i.listing_id where l.slug = 'boulevarden-46' and typ = $1 order by i.ordning", [typ])).rows.map((r) => r.id as string)
const hemmet = async () => (await lasHem(db)).find((h) => h.slug === 'boulevarden-46')!

test('Markus punkt på planritningen följer med fotot till besökaren', async () => {
  const [forsta, andra] = await bilder('foto')
  assert.equal((await hemmet()).foton[0]!.punkt, null)
  assert.equal(await sparaPunkt(db, MARKUS, andra!, { x: 41.5, y: 62 }), true)
  assert.deepEqual((await hemmet()).foton.map((f) => f.punkt), [null, { x: 41.5, y: 62 }, null])
  // Punkten hör till fotot, så den följer med när ordningen ändras.
  await ordnaBilder(db, MARKUS, (await db.query("select id from listings where slug = 'boulevarden-46'")).rows[0].id, [andra!, forsta!, (await bilder('foto'))[2]!])
  assert.deepEqual((await hemmet()).foton[0]!.punkt, { x: 41.5, y: 62 })
  await sparaPunkt(db, MARKUS, andra!, null)
  assert.equal((await hemmet()).foton[0]!.punkt, null)
  assert.equal(await sparaPunkt(db, EVA, andra!, { x: 1, y: 1 }), false)
})

test('punkterna försvinner med planritningen, och ett foto som blir planritning tappar sin', async () => {
  const [forsta, andra] = await bilder('foto')
  const [plan] = await bilder('planritning')
  await sparaPunkt(db, MARKUS, forsta!, { x: 10, y: 10 })
  await sparaPunkt(db, MARKUS, andra!, { x: 20, y: 20 })
  await db.query('begin')
  await sparaBildUtanTransaktion(forsta!)
  assert.equal((await db.query('select plan_x from listing_images where id = $1', [forsta])).rows[0].plan_x, null)
  await db.query('rollback')
  await db.query('begin')
  await db.query('delete from listing_images where id = $1', [plan])
  assert.equal((await db.query('select count(*)::int as n from listing_images where plan_x is not null')).rows[0].n, 0)
  await db.query('rollback')
  assert.equal((await db.query('select count(*)::int as n from listing_images where plan_x is not null')).rows[0].n, 2)
})

/** Samma ändring som sidan gör när Markus byter rum till Planritning. */
async function sparaBildUtanTransaktion(id: string) {
  const utan = { query: (sql: string, v?: unknown[]) => (/^(begin|commit)$/.test(sql) ? Promise.resolve({ rows: [] }) : db.query(sql, v)) }
  assert.equal(await sparaBild(utan, MARKUS, id, { rum: 'Planritning' }), true)
}
