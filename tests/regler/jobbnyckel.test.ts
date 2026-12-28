import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nyckelnDuger, rattNyckel } from '../../lib/jobbnyckel.ts'

test('bara den som har nyckeln får köra jobben', () => {
  const nyckel = 'k'.repeat(32)
  assert.equal(rattNyckel(`Bearer ${nyckel}`, nyckel), true)
  for (const fel of [null, '', nyckel, `Bearer ${nyckel}x`, `Bearer ${'k'.repeat(31)}`, 'Bearer ', `bearer ${nyckel}`, 'Bearer ååå']) {
    assert.equal(rattNyckel(fel, nyckel), false, String(fel))
  }
})

test('utan nyckel, eller med en för kort, är vägen stängd', () => {
  assert.equal(rattNyckel('Bearer ', ''), false)
  assert.equal(rattNyckel('Bearer undefined', undefined), false)
  assert.equal(rattNyckel('Bearer kort', 'kort'), false)
  assert.deepEqual([undefined, '', 'kort', 'k'.repeat(16)].map((n) => nyckelnDuger(n)), [false, false, false, true])
})
