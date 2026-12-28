import { test } from 'node:test'
import assert from 'node:assert/strict'
import { jamntTak } from '../../lib/stapel.ts'
import { dagtext } from '../../lib/tid.ts'

test('skalan slutar på ett jämnt tal som får plats med det största värdet', () => {
  assert.deepEqual([0, 1, 4, 5, 9, 11, 13, 17, 21, 51, 100, 118, 1240].map(jamntTak), [4, 4, 4, 6, 10, 12, 16, 20, 40, 60, 100, 120, 1600])
  for (let n = 0; n < 3000; n++) assert.ok(jamntTak(n) >= n && jamntTak(n) % 2 === 0, String(n))
})

test('en dag skrivs med veckodag och månad', () => {
  assert.equal(dagtext('2026-12-25'), 'fredag 25 december')
  assert.equal(dagtext('2027-03-01'), 'måndag 1 mars')
})
