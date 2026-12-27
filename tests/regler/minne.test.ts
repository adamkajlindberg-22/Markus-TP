import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TOMT_MINNE, angra, las, satJamfor, satSparat, sparaSokning, svep } from '../../lib/minne.ts'
import { TOMT } from '../../lib/filter.ts'

test('det prototypen sparade går att läsa', () => {
  const m = las(JSON.stringify({ saved: ['a'], notes: { a: 'Hej' }, liked: ['a'], prof: { name: 'Eva', feats: ['Balkong'] } }))
  assert.deepEqual(m.saved, ['a'])
  assert.equal(m.notes.a, 'Hej')
  assert.equal(m.prof?.name, 'Eva')
  assert.deepEqual(m.nope, [])
})

test('trasigt innehåll ger ett tomt minne i stället för en trasig sida', () => {
  for (const s of [null, '', '{', 'null', '[]', '{"saved":"x","notes":5,"searches":[1],"log":[null]}']) {
    assert.deepEqual(las(s), TOMT_MINNE)
  }
})

test('senast sparade hem hamnar först och dubbleras inte', () => {
  let m = satSparat(TOMT_MINNE, 'a', true)
  m = satSparat(m, 'b', true)
  m = satSparat(m, 'a', true)
  assert.deepEqual(m.saved, ['a', 'b'])
})

test('ett hem som tas bort från Sparat lämnar också jämförelsen', () => {
  const m = satSparat({ ...TOMT_MINNE, saved: ['a', 'b'], cmp: ['a', 'b'] }, 'a', false)
  assert.deepEqual(m.cmp, ['b'])
})

test('gilla sparar hemmet, och ångra tar bort det igen', () => {
  const efter = svep(TOMT_MINNE, 'a', 'y')
  assert.deepEqual([efter.liked, efter.saved], [['a'], ['a']])
  const angrat = angra(efter)
  assert.deepEqual([angrat.liked, angrat.saved, angrat.log], [[], [], []])
})

test('ångra rör inte ett hem som var sparat redan före svepet', () => {
  const m = angra(svep({ ...TOMT_MINNE, saved: ['a'] }, 'a', 'y'))
  assert.deepEqual(m.saved, ['a'])
})

test('högst tre hem går att jämföra', () => {
  const tre = { ...TOMT_MINNE, cmp: ['a', 'b', 'c'] }
  assert.equal(satJamfor(tre, 'd', true), null)
  assert.deepEqual(satJamfor(tre, 'a', false)?.cmp, ['b', 'c'])
})

test('samma sökning sparas bara en gång, oavsett sortering', () => {
  let m = sparaSokning(TOMT_MINNE, { ...TOMT, a: 'Täby Park', s: 'pl' })
  m = sparaSokning(m, { ...TOMT, a: 'Täby Park' })
  assert.equal(m.searches.length, 1)
  assert.equal(m.searches[0]!.s, '')
})
