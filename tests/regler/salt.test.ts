import { test } from 'node:test'
import assert from 'node:assert/strict'
import { franUrl } from '../../lib/filter.ts'
import { pris, tillSalu } from '../../lib/format.ts'
import { liknande } from '../../lib/liknande.ts'
import { knappForHem, mejl } from '../../lib/mejl.ts'
import { hemJsonLd } from '../../lib/strukturerad-data.ts'
import { kommande, tid, tidskort } from '../../lib/tid.ts'
import { pahittat } from '../stod/hem.ts'

const salt = pahittat({ slug: 'salt', status: 'sald', pris: 4_000_000 })
const kvar = pahittat({ slug: 'kvar' })

test('sålda hem lämnar listorna och förslagen', () => {
  assert.deepEqual([salt, kvar].filter(tillSalu).map((h) => h.slug), ['kvar'])
  assert.deepEqual(liknande(pahittat({ slug: 'x' }), [salt, kvar]).map((h) => h.slug), ['kvar'])
  assert.equal(franUrl(new URLSearchParams('status=sald')).st, '')
})

test('ett sålt hem visar Såld i stället för priset och erbjuds inte till Google', () => {
  assert.equal(pris(salt), 'Såld')
  assert.equal('offers' in hemJsonLd({ ...salt, rubrik: null, bilder: [] }, 'https://x.se'), false)
})

const visning = { id: '1', start: '2027-01-14T16:00:00.000Z', slut: '2027-01-14T16:30:00.000Z', fullbokad: false }

test('visningstider skrivs på svenska i svensk tid, sommar som vinter', () => {
  assert.equal(tid(visning), 'torsdag 14 januari kl. 17.00 till 17.30')
  assert.equal(tid({ start: '2027-07-04T10:00:00Z', slut: '2027-07-04T11:15:00Z' }), 'söndag 4 juli kl. 12.00 till 13.15')
  assert.equal(tidskort(visning.start), '14 januari kl. 17.00')
})

test('visningar som är slut visas inte', () => {
  assert.equal(kommande([visning], Date.parse('2027-01-14T16:29:00Z')).length, 1)
  assert.equal(kommande([visning], Date.parse('2027-01-14T16:30:00Z')).length, 0)
})

test('finns det visningstider bokar man visning, även före försäljningsstart', () => {
  const snart = pahittat({ status: 'snart' })
  assert.equal(knappForHem(snart, []), 'Anmäl intresse')
  assert.equal(knappForHem(snart, [visning]), 'Boka visning')
  const u = mejl('hem', { hem: snart, visningar: [visning] })
  assert.equal(u.typ, 'visning')
  assert.deepEqual(u.visningar, [visning])
  assert.doesNotMatch(u.text, /När kan jag/)
})
