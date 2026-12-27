import { test } from 'node:test'
import assert from 'node:assert/strict'
import { efterSparat, krockar, skriv, utan } from '../../lib/hemutkast.ts'
import { egenText, sammaFalt, type Formular } from '../../lib/maklare.ts'

const server = { titel: 'Nygatan 1', rubrik: 'Först', pris: '4 000 000', egenskaper: ['Hiss'] } as Formular

test('utkastet minns bara det som skiljer sig, och vad som stod där när mäklaren började', () => {
  const ett = skriv({}, server, 'rubrik', 'Ny')
  assert.deepEqual(ett, { falt: { rubrik: 'Ny' }, fran: { rubrik: 'Först' } })
  const tva = skriv(ett, { ...server, rubrik: 'Från datorn' }, 'rubrik', 'Nyare')
  assert.deepEqual(tva, { falt: { rubrik: 'Nyare' }, fran: { rubrik: 'Först' } })
  assert.deepEqual(skriv(ett, server, 'rubrik', 'Först'), {})
  assert.deepEqual(utan(skriv(ett, server, 'pris', '1'), 'rubrik'), { falt: { pris: '1' }, fran: { pris: '4 000 000' } })
})

test('ett fält krockar när någon annan har sparat det sedan mäklaren började', () => {
  const u = skriv(skriv({}, server, 'rubrik', 'Ny'), server, 'pris', '5 000 000')
  assert.deepEqual(krockar(u, server), [])
  assert.deepEqual(krockar(u, { ...server, rubrik: 'Från datorn' }), ['rubrik'])
  assert.deepEqual(krockar(u, { ...server, rubrik: 'Ny' }), [], 'samma text på båda')
  assert.deepEqual(krockar(u, { ...server, pris: '4000000' }), [], 'samma belopp skrivet på ett annat sätt')
})

test('det som skrivs medan något sparas ligger kvar och krockar inte med det egna sparade', () => {
  let u = skriv(skriv({}, server, 'rubrik', 'A'), server, 'pris', '5 000 000')
  const skickat = u.falt!
  u = skriv(u, server, 'rubrik', 'AB')
  const kvar = efterSparat(u, skickat)
  assert.deepEqual(kvar, { falt: { rubrik: 'AB' }, fran: { rubrik: 'A' } })
  assert.deepEqual(krockar(kvar, { ...server, ...skickat }), [])
  assert.deepEqual(efterSparat({ falt: skickat, fran: {} }, skickat), {})
})

test('uppgifter jämförs som de sparas, inte som de skrivs', () => {
  assert.ok(sammaFalt('pris', '4 995 000 kr', '4995000'))
  assert.ok(sammaFalt('beskrivning', 'Ett  ord.\n\nTvå.', 'Ett ord.\n\n\nTvå.'))
  assert.ok(!sammaFalt('egenskaper', ['Hiss'], ['Hiss', 'Balkong']))
})

test('en bildtext som följer av rummet räknas inte som egen', () => {
  assert.equal(egenText('Kök, Nygatan 1', 'Nygatan 1'), '')
  assert.equal(egenText('Kök med ö, Nygatan 1', 'Nygatan 1'), 'Kök med ö, Nygatan 1')
  assert.equal(egenText('', 'Nygatan 1'), '')
})
