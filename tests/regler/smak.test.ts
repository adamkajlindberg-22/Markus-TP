import { test } from 'node:test'
import assert from 'node:assert/strict'
import { smak, rangordna } from '../../lib/smak.ts'
import { hem, pahittat } from '../stod/hem.ts'

const drag = (gillade: Parameters<typeof smak>[0], nej: Parameters<typeof smak>[1] = []) =>
  smak(gillade, nej)?.drag.map((d) => d.namn) ?? []

test('utan gillade hem finns ingen smak', () => {
  assert.equal(smak([], []), null)
})

test('ett drag kräver att minst två gillade hem har det', () => {
  assert.deepEqual(drag([pahittat({ egenskaper: ['Balkong'], omrade: 'A' })]), [])
})

test('ett drag kräver att minst hälften av de gillade har det', () => {
  const med = pahittat({ egenskaper: ['Garage'], omrade: 'A' })
  const utan = (omrade: string) => pahittat({ omrade })
  assert.ok(drag([med, med, utan('B'), utan('C')]).includes('Garage'))
  assert.ok(!drag([med, med, utan('B'), utan('C'), utan('D')]).includes('Garage'))
})

test('avvisade hem med samma drag sänker dess plats', () => {
  const bada = pahittat({ egenskaper: ['Balkong', 'Uteplats'], omrade: 'A' })
  const annat = pahittat({ egenskaper: ['Balkong', 'Uteplats'], omrade: 'B' })
  const nej = pahittat({ egenskaper: ['Balkong'], omrade: 'C' })
  assert.deepEqual(drag([bada, annat]), ['Balkong', 'Uteplats'])
  assert.deepEqual(drag([bada, annat], [nej]), ['Uteplats', 'Balkong'])
})

test('de fyra första hemmen i urvalet ger samma smak som i prototypen', () => {
  const s = smak(
    ['boulevarden-21-fyra', 'parkallen-31a', 'stationsvagen-12', 'vinnarcirkeln-15'].map(hem),
    [],
  )
  assert.ok(s?.drag.some((d) => d.namn === 'Balkong' && d.varfor === '3 av 4 hem du gillade'))
  assert.ok(s?.drag.some((d) => d.namn === '3 rum'))
  assert.ok(s?.drag.some((d) => d.namn === 'Täby Park'))
  assert.equal(s?.mellanstorlek, 85)
})

test('listan över gillade hem börjar med det som liknar smaken mest', () => {
  const gillade = ['toftesta-by-39', 'parkallen-13', 'vintergaloppsgatan-41', 'boulevarden-46'].map(hem)
  const r = rangordna(gillade, smak(gillade, []))
  assert.equal(r.at(-1)?.hem.slug, 'toftesta-by-39')
  assert.ok(r[0]!.varfor.length > 0)
})
