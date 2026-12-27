import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hemSomPassar, jamfor } from '../../lib/passar.ts'
import { HEM, hem, pahittat } from '../stod/hem.ts'

test('varje önskemål hamnar under stämmer eller saknar', () => {
  const r = jamfor(hem('stationsvagen-12'), {
    rmin: '3',
    max: '4000000',
    area: 'Roslags Näsby',
    feats: ['Balkong', 'Garage'],
  })
  assert.deepEqual(r.stammer, ['minst 3 rum', 'Roslags Näsby', 'balkong'])
  assert.deepEqual(r.saknar, ['inom din budget', 'garage'])
})

test('ett hem utan pris bedöms varken som inom eller över budget', () => {
  const r = jamfor(pahittat({ rum: 3 }), { rmin: '3', max: '2000000' })
  assert.deepEqual(r, { stammer: ['minst 3 rum'], saknar: [] })
})

test('hem som saknar mer än ett önskemål visas inte', () => {
  const lista = hemSomPassar(HEM, { rmin: '3', feats: ['Balkong', 'Garage'] })
  assert.ok(lista.length > 0)
  assert.ok(lista.every((x) => x.saknar.length <= 1 && x.stammer.length >= 1))
})

test('bäst träff kommer först och listan är högst fem hem lång', () => {
  const lista = hemSomPassar(HEM, { area: 'Täby Park', feats: ['Balkong'] })
  assert.equal(lista.length, 5)
  assert.equal(lista[0]!.saknar.length, 0)
})

test('utan önskemål finns inget att matcha', () => {
  assert.deepEqual(hemSomPassar(HEM, {}), [])
})
