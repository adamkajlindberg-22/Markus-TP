import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { bildkalla } from '../../lib/bildkalla.ts'

test('bara illustrationen av Täby Park får fotografens namn i delningsbilden', () => {
  const { hem } = JSON.parse(readFileSync('data/hem.json', 'utf8')) as { hem: { slug: string; bilder: { fil: string }[] }[] }
  assert.deepEqual(hem.filter((h) => bildkalla(h.bilder[0]?.fil)).map((h) => h.slug), ['taby-park-hogst-upp'])
  assert.equal(bildkalla(undefined), undefined)
})
