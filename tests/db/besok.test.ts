import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Client } from 'pg'
import { besoken, raknaBesok } from '../../lib/besok-sql.ts'
import { somBesokare } from '../../lib/hem-sql.ts'
import { som } from '../../lib/som.ts'
import { fyllMedHem, tillfalligDatabas } from './stod.ts'

const [MARKUS, ANNA] = ['00000000-0000-4000-8000-00000000000c', '00000000-0000-4000-8000-00000000000a']
let db: Client
let stang: () => Promise<void>

before(async () => {
  ;({ db, stang } = await tillfalligDatabas('besok'))
  await fyllMedHem(db)
  await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1, 'm@example.test', now()), ($2, 'a@example.test', now())", [MARKUS, ANNA])
  await db.query("insert into profiles (id, roll) values ($1, 'agent'), ($2, 'besokare')", [MARKUS, ANNA])
})
after(() => stang())
beforeEach(() => db.query('truncate listing_visits, intern.forsok'))

const antal = async () => (await db.query('select l.slug, v.antal from listing_visits v join listings l on l.id = v.listing_id order by 1')).rows
const forDagarSedan = (dagar: number, n: number, slug = 'boulevarden-27') =>
  db.query("insert into listing_visits (listing_id, dag, antal) select id, (now() at time zone 'Europe/Stockholm')::date - $1::int, $2 from listings where slug = $3", [dagar, n, slug])

test('varje besök räknas en gång per hem och dag, utan att något om besökaren sparas', async () => {
  await raknaBesok(db, 'boulevarden-27', null)
  await raknaBesok(db, 'boulevarden-27', ANNA)
  await raknaBesok(db, 'boulevarden-46', null)
  assert.deepEqual(await antal(), [{ slug: 'boulevarden-27', antal: 2 }, { slug: 'boulevarden-46', antal: 1 }])
  const { fields } = await db.query('select * from listing_visits')
  assert.deepEqual(fields.map((f) => f.name), ['listing_id', 'dag', 'antal'])
})

test('mäklarens egna besök, dolda hem och påhittade adresser räknas inte', async () => {
  await raknaBesok(db, 'boulevarden-27', MARKUS)
  await raknaBesok(db, 'finns-inte', null)
  await db.query("update listings set publicerad = null where slug = 'boulevarden-46'")
  await raknaBesok(db, 'boulevarden-46', null)
  await db.query("update listings set publicerad = now() where slug = 'boulevarden-46'")
  assert.deepEqual(await antal(), [])
})

test('ett skript kan inte blåsa upp siffrorna hur mycket som helst', async () => {
  for (let i = 0; i < 130; i++) await raknaBesok(db, 'boulevarden-27', null)
  assert.deepEqual(await antal(), [{ slug: 'boulevarden-27', antal: 100 }])
  await raknaBesok(db, 'boulevarden-46', null)
  assert.equal((await antal()).length, 2, 'andra hem påverkas inte')
})

test('mäklaren ser besöken per hem och per dag', async () => {
  await forDagarSedan(0, 3)
  await forDagarSedan(6, 4)
  await forDagarSedan(7, 10)
  await forDagarSedan(29, 20)
  await forDagarSedan(30, 100)
  await forDagarSedan(1, 5, 'boulevarden-46')
  const b = await besoken(db, MARKUS)
  assert.equal(b.hem.length, 19, 'även hem utan besök')
  assert.deepEqual(b.hem.slice(0, 2).map(({ titel, vecka, manad, totalt }) => [titel, vecka, manad, totalt]), [
    ['Boulevarden 27', 7, 37, 137],
    ['Boulevarden 46', 5, 5, 5],
  ])
  assert.equal(b.dagar.length, 30)
  assert.deepEqual([b.dagar.at(-1)!.antal, b.dagar.at(-2)!.antal, b.dagar.at(-3)!.antal, b.dagar[0]!.antal], [3, 5, 0, 20])
  assert.match(b.sedan!, /^\d{4}-\d\d-\d\d$/)
})

test('bara mäklaren når siffrorna, och ingen kan ändra dem', async () => {
  await forDagarSedan(0, 3)
  await assert.rejects(somBesokare(db, 'select * from listing_visits'), /permission denied/)
  const hon = await besoken(db, ANNA)
  assert.deepEqual([hon.hem, hon.sedan], [[], null])
  for (const vem of [ANNA, MARKUS]) {
    await assert.rejects(som(db, vem, () => db.query('update listing_visits set antal = 900')), /permission denied/)
  }
})
