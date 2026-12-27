import test from 'node:test'
import assert from 'node:assert/strict'
import { korta, sokbeskrivning } from '../../lib/format.ts'
import { HEM, hem } from '../stod/hem.ts'

test('en lång text kortas mellan två ord', () => {
  assert.equal(korta('Ljus trea med stor balkong', 14), 'Ljus trea med…')
  assert.equal(korta('Ljus trea', 14), 'Ljus trea')
  assert.equal(korta('Ljus trea, balkong', 11), 'Ljus trea…')
})

test('beskrivningen för sökmotorer börjar med adress, storlek och pris', () => {
  const h = hem('stationsvagen-12')
  const text = sokbeskrivning(h, 'Trea med balkong.').replace(/\u00a0/g, ' ')
  assert.equal(text, 'Stationsvägen 12, 3 rum, 78 m², Roslags Näsby. 4 995 000 kr. Trea med balkong.')
})

test('ett hem utan pris får inget pris i beskrivningen', () => {
  assert.doesNotMatch(sokbeskrivning(hem('boulevarden-27'), null), /kr|pris/i)
})

test('beskrivningarna är olika och högst 160 tecken', () => {
  const alla = HEM.map((h) => sokbeskrivning(h, 'x '.repeat(200)))
  assert.equal(new Set(alla).size, HEM.length)
  assert.ok(alla.every((t) => t.length <= 160))
})
