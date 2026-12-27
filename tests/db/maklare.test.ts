import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Client } from 'pg'
import { importera, lasDatafiler } from '../../scripts/databas.ts'
import { gorTillAgent, taBortAgent } from '../../lib/agent-sql.ts'
import { lasHem } from '../../lib/hem-sql.ts'
import { fyllMedHem, tillfalligDatabas } from './stod.ts'

const EVA = '00000000-0000-4000-8000-00000000000a'
const MARKUS = '00000000-0000-4000-8000-00000000000c'
const VISNING = '20000000-0000-4000-8000-000000000001'

let db: Client
let stang: () => Promise<void>
let hem: string

/** Kör frågan inloggad som någon och ångrar allt efteråt. */
async function som(vem: string | null, sql: string, varden: unknown[] = []) {
  await db.query('begin')
  try {
    await db.query(`set local role ${vem ? 'authenticated' : 'anon'}`)
    await db.query("select set_config('request.jwt.claims', $1, true)", [vem ? JSON.stringify({ sub: vem }) : ''])
    return await db.query(sql, varden)
  } finally {
    await db.query('rollback')
  }
}
const nekas = (vem: string | null, sql: string, varden?: unknown[]) =>
  assert.rejects(som(vem, sql, varden), /permission denied|row-level security/, sql)

before(async () => {
  ;({ db, stang } = await tillfalligDatabas('maklare'))
})
after(() => stang?.())

beforeEach(async () => {
  await db.query('truncate listings, buildings, leads, viewings, hamtningar cascade; delete from storage.objects; delete from auth.users')
  await fyllMedHem(db)
  hem = (await db.query("select id from listings where slug = 'boulevarden-51'")).rows[0].id
  for (const [id, epost, roll] of [[EVA, 'eva@example.test', 'besokare'], [MARKUS, 'agent@example.test', 'agent']]) {
    await db.query('insert into auth.users values ($1, $2, now())', [id, epost])
    await db.query('insert into profiles (id, roll) values ($1, $2)', [id, roll])
  }
  await db.query("insert into viewings (id, listing_id, start, slut, platser) values ($1, $2, now() + interval '1 day', now() + interval '25 hours', 1)", [VISNING, hem])
})

const UTKAST = `insert into listings (slug, titel, omrade, status, boendeform) values ('testgatan-1', 'Testgatan 1', 'Täby Park', 'snart', 'Bostadsrätt')`

test('mäklaren kan lägga till och ändra hem, bilder, egenskaper och visningar', async () => {
  assert.equal((await som(MARKUS, UTKAST)).rowCount, 1)
  assert.equal((await som(MARKUS, "update listings set status = 'sald', pris = 1 where id = $1", [hem])).rowCount, 1)
  assert.equal((await som(MARKUS, `insert into listing_images (listing_id, typ, ordning, fil, alt_text, bredd, hojd) values ($1, 'foto', 99, '/x', '', 1, 1)`, [hem])).rowCount, 1)
  assert.equal((await som(MARKUS, 'delete from listing_images where listing_id = $1', [hem])).rowCount, 4)
  assert.equal((await som(MARKUS, 'delete from listing_features where listing_id = $1 returning 1', [hem])).rowCount! > 0, true)
  assert.equal((await som(MARKUS, 'update viewings set platser = 5')).rowCount, 1)
  assert.equal((await som(MARKUS, 'delete from viewings')).rowCount, 1)
})

test('ingen annan kan ändra hem, bilder, egenskaper eller visningar', async () => {
  await nekas(EVA, UTKAST)
  await nekas(EVA, `insert into listing_images (listing_id, typ, ordning, fil, alt_text, bredd, hojd) values ($1, 'foto', 99, '/x', 'x', 1, 1)`, [hem])
  await nekas(EVA, "insert into listing_features (listing_id, egenskap) values ($1, 'x')", [hem])
  await nekas(EVA, "insert into viewings (listing_id, start, slut) values ($1, now(), now() + interval '1 hour')", [hem])
  for (const sql of ['update listings set pris = 1', 'delete from listings', 'update listing_images set ordning = 9', 'delete from listing_images', 'delete from listing_features', 'update viewings set platser = 9', 'delete from viewings']) {
    assert.equal((await som(EVA, sql)).rowCount, 0, sql)
    await nekas(null, sql)
  }
  await nekas(null, UTKAST)
})

test('mäklaren ser utkast, men ingen annan gör det', async () => {
  await db.query('update listings set publicerad = null where id = $1', [hem])
  for (const [vem, antal] of [[MARKUS, 1], [EVA, 0], [null, 0]] as const) {
    for (const [tabell, falt] of [['listings', 'id'], ['viewings', 'listing_id']]) {
      assert.equal((await som(vem, `select 1 from ${tabell} where ${falt} = $1`, [hem])).rowCount, antal, `${vem} ${tabell}`)
    }
    assert.equal((await som(vem, 'select 1 from listing_images where listing_id = $1', [hem])).rowCount, antal * 4)
  }
})

test('en bild utan beskrivning syns bara för mäklaren', async () => {
  await db.query("update listing_images set alt_text = '' where listing_id = $1 and ordning = 1", [hem])
  assert.equal((await som(null, 'select 1 from listing_images where listing_id = $1', [hem])).rowCount, 3)
  assert.equal((await som(EVA, 'select 1 from listing_images where listing_id = $1', [hem])).rowCount, 3)
  assert.equal((await som(MARKUS, 'select 1 from listing_images where listing_id = $1', [hem])).rowCount, 4)
  assert.equal((await lasHem(db)).find((h) => h.slug === 'boulevarden-51')!.foton.length, 3)
})

test('bara ett eget hem som inte syns på sidan går att radera', async () => {
  assert.equal((await som(MARKUS, 'delete from listings where id = $1', [hem])).rowCount, 0)
  await db.query(UTKAST)
  assert.equal((await som(MARKUS, "delete from listings where slug = 'testgatan-1'")).rowCount, 1)
  await db.query("update listings set publicerad = now() where slug = 'testgatan-1'")
  assert.equal((await som(MARKUS, "delete from listings where slug = 'testgatan-1'")).rowCount, 0)
  await db.query("update listings set publicerad = null, kall_id = 'obj1' where slug = 'testgatan-1'")
  assert.equal((await som(MARKUS, "delete from listings where slug = 'testgatan-1'")).rowCount, 0)
})

test('mäklaren kan radera en anmälan, ingen annan', async () => {
  await db.query(`insert into leads (id, typ, namn, epost, meddelande, samtycke) values (gen_random_uuid(), 'fraga', 'x', 'x@x.se', 'x', now())`)
  assert.equal((await som(EVA, 'delete from leads')).rowCount, 0)
  await nekas(null, 'delete from leads')
  assert.equal((await som(MARKUS, 'delete from leads')).rowCount, 1)
})

test('en visning blir fullbokad när platserna är slut, och ingen besökare ser hur många som anmält sig', async () => {
  const full = async () => (await som(null, 'select intern.fullbokad(v.id) as full from viewings v')).rows[0].full
  assert.equal(await full(), false)
  await db.query(`insert into leads (id, typ, listing_id, viewing_id, namn, epost, meddelande, samtycke) values (gen_random_uuid(), 'visning', $1, $2, 'x', 'x@x.se', 'x', now())`, [hem, VISNING])
  assert.equal(await full(), true)
  await db.query('update viewings set platser = null')
  assert.equal(await full(), false)
})

test('en visning kan inte sluta innan den börjar eller dubbleras', async () => {
  const lagg = (slut: string) => db.query(`insert into viewings (listing_id, start, slut) values ($1, '2027-02-01 17:00+01', $2)`, [hem, slut])
  await assert.rejects(lagg('2027-02-01 16:00+01'), /violates/)
  await assert.rejects(lagg('2027-02-03 17:00+01'), /violates/)
  await lagg('2027-02-01 17:30+01')
  await assert.rejects(lagg('2027-02-01 18:00+01'), /viewings_en_per_tid/)
})

test('bara mäklaren når bildlagringen och hämtningens logg', async () => {
  const lagg = "insert into storage.objects (bucket_id, name) values ('hem', 'a.webp')"
  await nekas(null, lagg)
  await nekas(EVA, lagg)
  assert.equal((await som(MARKUS, lagg)).rowCount, 1)
  await nekas(MARKUS, "insert into storage.objects (bucket_id, name) values ('annan', 'a.webp')")
  await db.query('insert into hamtningar default values')
  assert.equal((await som(MARKUS, 'select 1 from hamtningar')).rowCount, 1)
  assert.equal((await som(EVA, 'select 1 from hamtningar')).rowCount, 0)
  await nekas(null, 'select 1 from hamtningar')
  await nekas(MARKUS, 'delete from hamtningar')
})

test('rollen delas ut till den som har loggat in, och går att ta tillbaka', async () => {
  const roll = async () => (await db.query('select roll from profiles where id = $1', [EVA])).rows[0]?.roll
  assert.equal(await gorTillAgent(db, ' EVA@example.test '), true)
  assert.equal(await roll(), 'agent')
  assert.equal(await taBortAgent(db, 'eva@example.test'), true)
  assert.equal(await roll(), 'besokare')
  await db.query('delete from profiles where id = $1', [EVA])
  assert.equal(await gorTillAgent(db, 'eva@example.test'), true)
  assert.equal(await roll(), 'agent')
  assert.equal(await gorTillAgent(db, 'ingen@example.test'), false)
  await db.query('update auth.users set email_confirmed_at = null where id = $1', [EVA])
  assert.equal(await gorTillAgent(db, 'eva@example.test'), false, 'adressen måste vara bekräftad')
})

test('importen skriver aldrig över det Markus själv har ändrat', async () => {
  await db.query(`update listings set pris = 1, status = 'sald', egna = '{pris,status,bilder,egenskaper}' where id = $1`, [hem])
  await db.query("update listing_images set alt_text = 'Köket' where listing_id = $1 and ordning = 1", [hem])
  await db.query('delete from listing_features where listing_id = $1', [hem])
  const d = await lasDatafiler()
  d.hem.hem.find((h) => h.slug === 'boulevarden-51')!.avgift = 1234
  await importera(db, d)
  const { rows } = await db.query('select pris, status, avgift from listings where id = $1', [hem])
  assert.deepEqual(rows, [{ pris: 1, status: 'sald', avgift: 1234 }])
  assert.equal((await db.query("select 1 from listing_images where alt_text = 'Köket'")).rowCount, 1)
  assert.equal((await db.query('select 1 from listing_features where listing_id = $1', [hem])).rowCount, 0)
})

test('importen ersätter inte nyare uppgifter med äldre', async () => {
  await db.query("update listings set pris = 1, senast_synkad = '2027-01-15 12:00+01' where id = $1", [hem])
  await importera(db, await lasDatafiler())
  assert.equal((await db.query('select pris from listings where id = $1', [hem])).rows[0].pris, 1)
})
