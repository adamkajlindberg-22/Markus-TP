import assert from 'node:assert/strict'
import { test } from 'node:test'
import { raknaForsaljning } from '../../lib/saljkalkyl.ts'

test('Skatteverkets eget exempel: 150 000 kr i vinst ger 33 000 kr i skatt', () => {
  const k = raknaForsaljning({ pris: 1_150_000, kopt: 1_000_000 })
  assert.deepEqual(k, { vinst: 150_000, skatt: 33_000, kvar: 1_117_000 })
})

test('kostnader och förbättringar minskar vinsten, men bara kostnader och lån minskar det som blir kvar', () => {
  const k = raknaForsaljning({ pris: 5_000_000, kopt: 3_000_000, forbattringar: 200_000, kostnader: 100_000, lan: 2_000_000 })!
  assert.equal(k.vinst, 1_700_000)
  assert.equal(Math.round(k.skatt), 374_000)
  assert.equal(Math.round(k.kvar), 2_526_000)
})

test('vid förlust blir det ingen skatt, och det som saknas till lånet syns som ett minus', () => {
  const k = raknaForsaljning({ pris: 2_000_000, kopt: 2_500_000, lan: 2_100_000 })
  assert.deepEqual(k, { vinst: -500_000, skatt: 0, kvar: -100_000 })
})

test('utan försäljningspris eller inköpspris räknas inget ut', () => {
  assert.equal(raknaForsaljning({ pris: null, kopt: 1_000_000 }), null)
  assert.equal(raknaForsaljning({ pris: 1_000_000, kopt: null }), null)
})
