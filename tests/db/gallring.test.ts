import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Client } from 'pg'
import { gallra } from '../../lib/gallring-sql.ts'
import { DAGAR, MANADER } from '../../lib/gallring.ts'
import { flytta, spara, uppgifter } from '../../lib/konto-sql.ts'
import { sattAnmalningsstatus } from '../../lib/maklare-sql.ts'
import { TOMT_MINNE } from '../../lib/minne.ts'
import { fyllMedHem, tillfalligDatabas } from './stod.ts'

const id = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`
const MARKUS = id(99)
let db: Client
let stang: () => Promise<void>

before(async () => {
  ;({ db, stang } = await tillfalligDatabas('gallring'))
  await fyllMedHem(db)
})
after(() => stang())
beforeEach(async () => {
  await db.query('truncate leads, intern.forsok; delete from auth.users')
  await konto(99, { roll: 'agent' })
})

/** Ett konto som senast användes för så många månader sedan. */
async function konto(n: number, { manader = 0, roll = 'besokare', bekraftat = true, dagar = 0 } = {}) {
  await db.query(
    `insert into auth.users (id, email, email_confirmed_at, last_sign_in_at, created_at)
     select $1, $2, case when $3 then t end, case when $3 then t end, t from (select now() - make_interval(months => $4, days => $5) as t) x`,
    [id(n), `p${n}@example.test`, bekraftat, manader, dagar],
  )
  if (bekraftat) await db.query('insert into profiles (id, roll, senast_anvand) values ($1, $2, current_date - make_interval(months => $3, days => $4))', [id(n), roll, manader, dagar])
}
const anmalan = (n: number, status: string, { skapad = 0, klar = 0, person = null as string | null } = {}) =>
  db.query(
    `with ny as (insert into leads (id, typ, namn, epost, meddelande, samtycke, skapad, user_id)
       values ($1, 'fraga', 'Test', 't@example.test', 'Hej', now(), now() - make_interval(months => $2), $3) returning id)
     select from ny`,
    [id(n), skapad, person],
  ).then(async () => {
    if (status !== 'ny') await db.query('update leads set status = $2 where id = $1', [id(n), status])
    if (status === 'klar') await db.query('update leads set klar_sedan = now() - make_interval(months => $2) where id = $1', [id(n), klar])
  })
const kvar = async (tabell: 'leads' | 'auth.users') => (await db.query(`select id from ${tabell} order by id`)).rows.map((r) => Number(r.id.slice(-2)))

test('en klar anmälan raderas efter tolv månader, en öppen efter 24, och resten ligger kvar', async () => {
  assert.deepEqual([MANADER.klarAnmalan, MANADER.oppenAnmalan], [12, 24])
  await anmalan(1, 'klar', { skapad: 20, klar: 13 })
  await anmalan(2, 'klar', { skapad: 30, klar: 11 })
  await anmalan(3, 'ny', { skapad: 25 })
  await anmalan(4, 'kontaktad', { skapad: 25 })
  await anmalan(5, 'kontaktad', { skapad: 23 })
  await anmalan(6, 'ny')
  assert.equal((await gallra(db)).anmalningar, 3)
  assert.deepEqual(await kvar('leads'), [2, 5, 6])
  assert.deepEqual(await gallra(db), { anmalningar: 0, konton: 0 })
})

test('tiden räknas från när Markus markerade anmälan som klar, och börjar om ifall den öppnas igen', async () => {
  await anmalan(1, 'ny', { skapad: 14 })
  const sedan = async () => (await db.query('select klar_sedan from leads')).rows[0].klar_sedan as Date | null
  assert.equal(await sedan(), null)
  await sattAnmalningsstatus(db, MARKUS, id(1), 'klar')
  assert.ok(Date.now() - (await sedan())!.getTime() < 60_000)
  await gallra(db)
  assert.deepEqual(await kvar('leads'), [1])
  await db.query("update leads set klar_sedan = now() - interval '5 months'")
  await db.query("update leads set status = 'klar'")
  assert.ok(Date.now() - (await sedan())!.getTime() > 60_000, 'samma status igen flyttar inte tiden')
  await sattAnmalningsstatus(db, MARKUS, id(1), 'kontaktad')
  assert.equal(await sedan(), null)
})

test('en gammal anmälan som öppnas igen får ligga kvar i 24 månader till', async () => {
  await anmalan(1, 'klar', { skapad: 25, klar: 2 })
  await sattAnmalningsstatus(db, MARKUS, id(1), 'kontaktad')
  await gallra(db)
  assert.deepEqual(await kvar('leads'), [1])
  await db.query("update leads set oppnad_igen = now() - interval '25 months'")
  await gallra(db)
  assert.deepEqual(await kvar('leads'), [])
})

test('listan över mejlade hem raderas när personen har stängt av mejlen, men inte förr', async () => {
  await konto(1)
  await konto(2)
  for (const n of [1, 2]) {
    await db.query("insert into saved_searches (user_id, filter, bevakning, bevakad_fran) values ($1, '{}', true, now())", [id(n)])
    await db.query('insert into watch_mails (user_id, listing_id) select $1, id from listings limit 3', [id(n)])
  }
  const mejlade = async () => (await db.query('select distinct user_id from watch_mails order by 1')).rows.map((r) => Number(r.user_id.slice(-2)))
  await gallra(db)
  assert.deepEqual(await mejlade(), [1, 2])
  await db.query('update saved_searches set bevakning = false, bevakad_fran = null where user_id = $1', [id(1)])
  await db.query('update profiles set bevaka_smak_fran = now() where id = $1', [id(1)])
  await gallra(db)
  assert.deepEqual(await mejlade(), [1, 2], 'hem som liknar bevakas fortfarande')
  await db.query('update profiles set bevaka_smak_fran = null')
  await gallra(db)
  assert.deepEqual(await mejlade(), [2])
})

test('ett konto som inte har använts på 24 månader raderas med allt sparat, men inte mäklarens', async () => {
  assert.equal(MANADER.konto, 24)
  await konto(1, { manader: 25 })
  await konto(2, { manader: 23 })
  await db.query("update auth.users set last_sign_in_at = now() - interval '40 months', created_at = now() - interval '50 months'")
  await db.query('insert into saved_listings (user_id, listing_id, sparad) select $1, id, now() from listings limit 2', [id(1)])
  await anmalan(8, 'kontaktad', { person: id(1) })
  await db.query("update profiles set senast_anvand = current_date - 2000 where roll = 'agent'")
  assert.equal((await gallra(db)).konton, 1)
  assert.deepEqual(await kvar('auth.users'), [2, 99])
  assert.equal((await db.query('select from saved_listings')).rows.length, 0)
  assert.deepEqual(await kvar('leads'), [8], 'en anmälan har sin egen tid och tappar bara kopplingen')
})

test('den som får mejl om nya hem använder sitt konto, även utan att logga in', async () => {
  await konto(1, { manader: 30 })
  await konto(2, { manader: 30 })
  await db.query('update profiles set bevaka_smak_fran = now() where id = $1', [id(1)])
  await db.query("insert into saved_searches (user_id, filter, bevakning, bevakad_fran) values ($1, '{}', true, now())", [id(2)])
  assert.equal((await gallra(db)).konton, 0)
  await db.query('update profiles set bevaka_smak_fran = null')
  assert.equal((await gallra(db)).konton, 1)
  assert.deepEqual(await kvar('auth.users'), [2, 99])
})

test('en inloggning som aldrig blev klar raderas efter en vecka', async () => {
  assert.equal(DAGAR.obekraftat, 7)
  await konto(1, { bekraftat: false, dagar: 8 })
  await konto(2, { bekraftat: false, dagar: 6 })
  assert.equal((await gallra(db)).konton, 1)
  assert.deepEqual(await kvar('auth.users'), [2, 99])
})

test('kontot räknas som använt när det hämtas, sparas eller fylls på från en ny enhet', async () => {
  const dagen = async () => (await db.query("select senast_anvand = current_date as i_dag from profiles where id = $1", [id(1)])).rows[0].i_dag
  for (const gor of [() => spara(db, id(1), []), () => flytta(db, id(1), TOMT_MINNE)]) {
    await db.query('delete from auth.users where id = $1', [id(1)])
    await konto(1, { manader: 20 })
    assert.equal(await dagen(), false)
    await gor()
    assert.equal(await dagen(), true)
  }
  assert.match(String((await uppgifter(db, id(1))).kontotAnvantSenast), /^\d{4}-\d\d-\d\d$/)
})

test('kontrollvärden för antal försök raderas efter ett dygn', async () => {
  await db.query("insert into intern.forsok (nyckel, start) values ('gammal', now() - interval '25 hours'), ('ny', now())")
  await gallra(db)
  assert.deepEqual((await db.query('select nyckel from intern.forsok')).rows, [{ nyckel: 'ny' }])
})
