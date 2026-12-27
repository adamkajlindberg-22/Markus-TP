import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nySedanSist } from '../../lib/kvarter.ts'

test('den som öppnar kartan för första gången möts inte av att allt är nytt', () => {
  assert.deepEqual(nySedanSist(null, ['a', 'b']), [])
})

test('hem som har kommit sedan förra besöket är nya', () => {
  assert.deepEqual(nySedanSist(['a', 'b', 'salt'], ['a', 'c', 'b', 'd']), ['c', 'd'])
  assert.deepEqual(nySedanSist([], ['a']), ['a'])
})
