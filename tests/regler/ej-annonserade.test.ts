import assert from 'node:assert/strict'
import { test } from 'node:test'
import { beskrivDolt, lasDolt, prisniva, rubrikForDolda } from '../../lib/ej-annonserade.ts'

const ifyllt = { egetNamn: 'Villan vid sjön', omrade: 'Täljö', boendeform: 'Villa', rum: '5', boarea: '142', pris: '7 850 000', godkant: true, synlig: true }

test('priset blir en nivå redan innan det sparas', () => {
  const last = lasDolt(ifyllt)
  assert.ok('dolt' in last)
  assert.deepEqual(last.dolt, { egetNamn: 'Villan vid sjön', omrade: 'Täljö', boendeform: 'Villa', rum: 5, boarea: 142, prisFran: 7_500_000, godkant: true, synlig: true })
  assert.ok(!JSON.stringify(last).includes('785'))
})

test('prisnivån skrivs som ett spann', () => {
  assert.equal(prisniva(7_500_000), '7,5 till 8 miljoner kr')
  assert.equal(prisniva(4_000_000), '4 till 4,5 miljoner kr')
  assert.equal(prisniva(0), 'under 500 000 kr')
  assert.equal(prisniva(null), 'pris ej angivet')
})

test('ett hem kan inte visas utan säljarens godkännande', () => {
  assert.deepEqual(lasDolt({ ...ifyllt, godkant: false }), { fel: { godkant: 'Kryssa i att säljaren har godkänt, annars kan hemmet inte visas.' } })
  assert.ok('dolt' in lasDolt({ ...ifyllt, godkant: false, synlig: false }))
})

test('en adress stoppas i fältet för område', () => {
  const last = lasDolt({ ...ifyllt, omrade: 'Täljö ringväg 47' })
  assert.deepEqual(last, { fel: { omrade: 'Skriv bara området, inte adressen. Det här syns för besökare.' } })
})

test('område och boendeform behövs, resten får vara tomt', () => {
  assert.deepEqual(lasDolt({}), { fel: { omrade: 'Skriv området.', boendeform: 'Välj boendeform.' } })
  const last = lasDolt({ omrade: 'Täljö', boendeform: 'Villa' })
  assert.deepEqual(last, { dolt: { egetNamn: '', omrade: 'Täljö', boendeform: 'Villa', rum: null, boarea: null, prisFran: null, godkant: false, synlig: false } })
})

test('besökaren ser område, storlek och prisnivå', () => {
  const h = { id: '1', omrade: 'Täljö', boendeform: 'Villa', rum: 5, boarea: 142, prisFran: 7_500_000 }
  assert.equal(beskrivDolt(h), 'Villa i Täljö, 5 rum, 142 m², 7,5 till 8 miljoner kr')
  assert.equal(beskrivDolt({ ...h, rum: null, boarea: null, prisFran: null }), 'Villa i Täljö, pris ej angivet')
})

test('antalet kommer från hemmen som finns, och utan hem nämns inget antal', () => {
  assert.equal(rubrikForDolda(0), 'Berätta vad du söker')
  assert.equal(rubrikForDolda(1), 'Ett hem som inte annonseras')
  assert.equal(rubrikForDolda(4), '4 hem som inte annonseras')
})
