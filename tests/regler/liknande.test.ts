import { test } from 'node:test'
import assert from 'node:assert/strict'
import { liknande } from '../../lib/liknande.ts'
import { HEM, hem } from '../stod/hem.ts'

test('tre liknande hem föreslås, aldrig hemmet självt', () => {
  for (const h of HEM) {
    const l = liknande(h, HEM)
    assert.equal(l.length, 3)
    assert.ok(!l.includes(h))
  }
})

test('samma område, rum och storlek väger tyngst', () => {
  const l = liknande(hem('parkallen-3-van-3'), HEM)
  assert.ok(l.every((h) => h.omrade === 'Täby Park' && h.rum === 2))
})
