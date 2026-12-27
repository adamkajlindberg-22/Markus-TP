import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { Client } from 'pg'
import type { Anmalan, SparadAnmalan } from '../../lib/anmalan.ts'
import { mejlaAnmalan, mejlaResten, sparaAnmalan } from '../../lib/anmalan-sql.ts'
import { innanforGransen } from '../../lib/grans.ts'
import { fyllMedHem, nyKoppling, tillfalligDatabas } from './stod.ts'

let db: Client
let stang: () => Promise<void>
const ny = (d: Partial<Anmalan> = {}): Anmalan => ({
  id: randomUUID(), typ: 'visning', hem: 'stationsvagen-12', namn: 'Eva', epost: 'eva@example.test', telefon: null, meddelande: 'Hej', visning: null, rattar: [], ...d,
})
const rader = async () => (await db.query('select * from leads order by skapad')).rows

before(async () => {
  ;({ db, stang } = await tillfalligDatabas('anmalan'))
  await fyllMedHem(db)
})
after(() => stang?.())
beforeEach(() => db.query("truncate leads, viewings, intern.forsok; update listings set status = 'salu' where slug = 'stationsvagen-12'"))

test('anmälan sparas med hemmet, samtycket och statusen Ny', async () => {
  const a = ny()
  await sparaAnmalan(db, a, null)
  const [rad] = await rader()
  assert.equal(rad.id, a.id)
  assert.equal(rad.status, 'ny')
  assert.ok(rad.samtycke instanceof Date && rad.listing_id && rad.mejlad === null)
})

test('samma anmälan skickad två gånger blir en rad och ett mejl', async () => {
  const a = ny()
  const skickat: SparadAnmalan[] = []
  for (let i = 0; i < 2; i++) {
    await sparaAnmalan(db, a, null)
    await mejlaAnmalan(db, a.id, async (x) => void skickat.push(x))
  }
  assert.equal((await rader()).length, 1)
  assert.equal(skickat.length, 1)
  assert.deepEqual([skickat[0]!.hem, skickat[0]!.slug], ['Stationsvägen 12', 'stationsvagen-12'])
})

test('ett hem som inte finns stoppar inte anmälan', async () => {
  await sparaAnmalan(db, ny({ hem: 'finns-inte' }), null)
  assert.equal((await rader())[0].listing_id, null)
})

test('går mejlet inte fram finns anmälan kvar och skickas vid nästa försök', async () => {
  const [ett, tva] = [ny(), ny()]
  await sparaAnmalan(db, ett, null)
  await assert.rejects(mejlaAnmalan(db, ett.id, async () => Promise.reject(new Error('mejltjänsten svarar inte'))), /svarar inte/)
  assert.equal((await rader())[0].mejlad, null)
  await sparaAnmalan(db, tva, null)

  const skickat: string[] = []
  const forsta = await mejlaResten(db, async (x) => {
    if (x.id === ett.id) throw new Error('fortfarande fel')
    skickat.push(x.id)
  })
  assert.deepEqual([forsta.skickade, forsta.fel.length], [1, 1], 'en som inte går att skicka stoppar inte de andra')
  assert.deepEqual(skickat, [tva.id])
  assert.equal((await mejlaResten(db, async (x) => void skickat.push(x.id))).skickade, 1)
  assert.deepEqual(skickat, [tva.id, ett.id])
  assert.equal((await mejlaResten(db, async () => assert.fail('allt är redan skickat'))).skickade, 0)
})

test('skickas anmälan redan av någon annan väntar försöket in hur det gick', async () => {
  const annan = await nyKoppling(db)
  try {
    const a = ny()
    await sparaAnmalan(db, a, null)
    let bryt = () => {}
    const forst = mejlaAnmalan(annan, a.id, () => new Promise((_, nej) => (bryt = () => nej(new Error('avbrott')))))
    await new Promise((r) => setTimeout(r, 100))
    let skickade = 0
    const sedan = mejlaAnmalan(db, a.id, async () => void skickade++)
    await new Promise((r) => setTimeout(r, 100))
    assert.equal(skickade, 0, 'väntar så länge den andra håller på')
    bryt()
    await assert.rejects(forst, /avbrott/)
    assert.equal(await sedan, true)
    assert.equal(skickade, 1)
  } finally {
    await annan.end()
  }
})

test('en inloggning till ett konto som hunnit raderas stoppar inte anmälan', async () => {
  await sparaAnmalan(db, ny(), randomUUID())
  const [rad] = await rader()
  assert.equal(rad.user_id, null)
})

test('svarar inte mejltjänsten ger omgången upp efter tre fel', async () => {
  for (let i = 0; i < 5; i++) await sparaAnmalan(db, ny(), null)
  let forsok = 0
  const { fel } = await mejlaResten(db, async () => {
    forsok++
    throw new Error('svarar inte')
  })
  assert.deepEqual([forsok, fel.length], [3, 3])
})

test('gränsen räknar per avsändare och sparar ingen adress i klartext', async () => {
  const prova = (vem: string) => innanforGransen(db, 'anmalan', vem, 2, '1 hour')
  assert.deepEqual([await prova('192.0.2.1'), await prova('192.0.2.1'), await prova('192.0.2.1')], [true, true, false])
  assert.equal(await prova('192.0.2.2'), true)
  assert.equal(await innanforGransen(db, 'inloggning', '192.0.2.1', 2, '1 hour'), true)
  assert.ok(!/192/.test(JSON.stringify((await db.query('select nyckel from intern.forsok')).rows)))
})

const nyVisning = async (platser: number | null, om = '1 day', slug = 'stationsvagen-12') =>
  (await db.query(
    `insert into viewings (listing_id, start, slut, platser) select id, now() + $2::interval, now() + $2::interval + interval '30 minutes', $3
     from listings where slug = $1 returning id`, [slug, om, platser])).rows[0].id as string

test('den sista platsen på en visning går bara till en, även när två skickar samtidigt', async () => {
  const visning = await nyVisning(1)
  const andra = await nyKoppling(db)
  try {
    const svar = await Promise.all([sparaAnmalan(db, ny({ visning }), null), sparaAnmalan(andra, ny({ visning, epost: 'ali@example.test' }), null)])
    assert.deepEqual(svar.sort(), ['full', 'sparad'])
    assert.equal((await rader()).length, 1)
  } finally {
    await andra.end()
  }
})

test('den som skickar om eller rättar sin anmälan behåller sin plats', async () => {
  const a = ny({ visning: await nyVisning(1) })
  assert.equal(await sparaAnmalan(db, a, null), 'sparad')
  assert.equal(await sparaAnmalan(db, a, null), 'sparad')
  assert.equal((await rader()).length, 1)
  assert.equal(await sparaAnmalan(db, { ...a, id: randomUUID(), rattar: [randomUUID(), a.id], meddelande: 'Rättat' }, null), 'sparad')
  assert.equal(await sparaAnmalan(db, { ...a, id: randomUUID(), rattar: [randomUUID(), a.id], epost: 'ny@example.test' }, null), 'sparad')
})

test('formuläret avslöjar inte vem som har bokat en full visning', async () => {
  const a = ny({ visning: await nyVisning(1) })
  await sparaAnmalan(db, a, null)
  const annanVisning = ny({ visning: await nyVisning(null, '2 days') })
  await sparaAnmalan(db, annanVisning, null)
  for (const rattar of [[], [randomUUID()], [annanVisning.id]]) {
    assert.equal(await sparaAnmalan(db, { ...a, id: randomUUID(), rattar }, null), 'full', 'rätt adress räcker inte')
  }
})

test('en visning av ett sålt hem går inte att välja', async () => {
  const visning = await nyVisning(null)
  await db.query("update listings set status = 'sald' where slug = 'stationsvagen-12'")
  assert.equal(await sparaAnmalan(db, ny({ visning }), null), 'borta')
})

test('en visning som är slut, borttagen eller hör till ett annat hem går inte att välja', async () => {
  for (const visning of [await nyVisning(null, '-2 hours'), randomUUID(), await nyVisning(null, '1 day', 'boulevarden-51')]) {
    assert.equal(await sparaAnmalan(db, ny({ visning }), null), 'borta')
  }
  assert.equal((await rader()).length, 0)
})

test('den valda tiden följer med i mejlet och finns kvar om visningen tas bort', async () => {
  const visning = await nyVisning(null)
  const a = ny({ visning })
  await sparaAnmalan(db, a, null)
  await db.query('delete from viewings')
  const skickat: SparadAnmalan[] = []
  await mejlaAnmalan(db, a.id, async (x) => void skickat.push(x))
  assert.ok(skickat[0]!.visning instanceof Date)
})
