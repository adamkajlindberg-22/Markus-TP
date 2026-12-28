import { test } from 'node:test'
import assert from 'node:assert/strict'
import { delarna, kalkylnot, rakna } from '../../lib/kalkyl.ts'

const nara = (faktiskt: number, vantat: number) =>
  assert.ok(Math.abs(faktiskt - vantat) < 0.01, `${faktiskt} skulle vara ${vantat}`)

test('Stationsvägen 12 kostar samma i månaden som i prototypen', () => {
  const k = rakna({ pris: 4_995_000, insats: 15, ranta: 3, avgift: 5534 })
  assert.equal(Math.round(k.ranta), 7635)
  assert.equal(Math.round(k.amortering), 7076)
  assert.equal(Math.round(k.total), 20246)
})

test('amorteringen är 2 procent när belåningen är över 70 procent', () => {
  assert.equal(rakna({ pris: 1_000_000, insats: 25, ranta: 3 }).amorteringssats, 2)
})

test('amorteringen är 1 procent vid exakt 70 procents belåning', () => {
  assert.equal(rakna({ pris: 1_000_000, insats: 30, ranta: 3 }).amorteringssats, 1)
})

test('amorteringskravet försvinner vid exakt 50 procents belåning', () => {
  const k = rakna({ pris: 1_000_000, insats: 50, ranta: 3 })
  assert.equal(k.amorteringssats, 0)
  assert.equal(k.amortering, 0)
})

test('avdraget är 30 procent på ränta upp till 100 000 kr per år', () => {
  // Lån 2 000 000 till 5 procent ger exakt 100 000 kr i ränta.
  nara(rakna({ pris: 4_000_000, insats: 50, ranta: 5 }).ranta, 70_000 / 12)
})

test('avdraget är 21 procent på räntan över 100 000 kr', () => {
  // Lån 4 000 000 till 5 procent ger 200 000 kr. Avdrag 30 000 + 21 000.
  nara(rakna({ pris: 8_000_000, insats: 50, ranta: 5 }).ranta, 149_000 / 12)
})

test('driftkostnad per år räknas om till månad och läggs till summan', () => {
  const utan = rakna({ pris: 2_000_000, insats: 15, ranta: 3 })
  const med = rakna({ pris: 2_000_000, insats: 15, ranta: 3, driftPerAr: 1200 })
  nara(med.total - utan.total, 100)
})

test('utan pris finns ingen kalkyl att visa', () => {
  assert.equal(rakna({ pris: null, insats: 15, ranta: 3 }), null)
  assert.equal(rakna({ pris: 0, insats: 15, ranta: 3 }), null)
})

test('noten nämner båda avdragsnivåerna och att det är ett räkneexempel', () => {
  const not = kalkylnot({ avgift: 5534, drift: null, hyrkop: false })
  assert.match(not, /[Rr]äkneexempel/)
  assert.match(not, /30 procent/)
  assert.match(not, /21 procent/)
  assert.match(not, /Driftkostnad ingår inte/)
})

test('noten säger när månadsavgiften saknas i annonsen', () => {
  assert.match(kalkylnot({ avgift: null, drift: 4000, hyrkop: false }), /ingen månadsavgift/)
})

test('noten säger att hyrköp inte ingår', () => {
  assert.match(kalkylnot({ avgift: null, drift: null, hyrkop: true }), /[Hh]yrköp/)
  assert.doesNotMatch(kalkylnot({ avgift: null, drift: null, hyrkop: false }), /[Hh]yrköp/)
})

test('delarna visas störst först med sin andel, och det som är noll utelämnas', () => {
  const k = rakna({ pris: 4_000_000, insats: 15, ranta: 3, avgift: 5_000 })
  const delar = delarna(k)
  assert.deepEqual(delar.map((d) => d.namn), ['Ränta', 'Amortering', 'Avgift'].sort((a, b) => delar.find((d) => d.namn === b)!.kr - delar.find((d) => d.namn === a)!.kr))
  assert.equal(Math.round(delar.reduce((s, d) => s + d.kr, 0)), Math.round(k.total))
  assert.equal(delar[0]!.andel, 1)
  assert.ok(delar.every((d) => d.andel > 0 && d.andel <= 1))
})
