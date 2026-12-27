import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TOMT, aktivt, beskriv, filtrera, franUrl, gomdaUtanPris, tillUrl } from '../../lib/filter.ts'
import { HEM } from '../stod/hem.ts'

const slugs = (f: Partial<typeof TOMT>) => filtrera(HEM, { ...TOMT, ...f }).map((h) => h.slug)

test('utan filter visas alla 19 hem med Markus urval först', () => {
  const s = slugs({})
  assert.equal(s.length, 19)
  assert.deepEqual(s.slice(0, 3), ['boulevarden-21-fyra', 'parkallen-31a', 'stationsvagen-12'])
})

test('statusflikarna ger 4, 12 och 3 hem', () => {
  assert.equal(slugs({ st: 'salu' }).length, 4)
  assert.equal(slugs({ st: 'snart' }).length, 12)
  assert.equal(slugs({ st: 'ny' }).length, 3)
})

test('högsta pris döljer hem utan pris, och det går att se att de dolts', () => {
  const f = { ...TOMT, st: 'salu', p: '2000000' }
  assert.deepEqual(filtrera(HEM, f).map((h) => h.slug), ['norra-parkpromenaden-37'])
  assert.equal(gomdaUtanPris(HEM, f), true)
  assert.equal(gomdaUtanPris(HEM, { ...TOMT, st: 'salu' }), false)
})

test('fyra rum betyder fyra eller fler, två rum betyder exakt två', () => {
  assert.deepEqual(slugs({ r: '4' }), ['boulevarden-21-fyra'])
  assert.ok(filtrera(HEM, { ...TOMT, r: '2' }).every((h) => h.rum === 2))
})

test('sökningen hittar adress, område och boendeform oavsett stora bokstäver', () => {
  assert.deepEqual(slugs({ q: ' STATIONS ' }), ['stationsvagen-12'])
  assert.equal(slugs({ q: 'löttingelund' }).length, 2)
  assert.deepEqual(slugs({ q: 'villa' }), ['taljo-ringvag-47'])
})

test('lägsta pris sorterar stigande och lägger hem utan pris sist', () => {
  const p = filtrera(HEM, { ...TOMT, s: 'pl' }).map((h) => h.pris)
  assert.equal(p[0], 914934)
  const forstaUtan = p.indexOf(null)
  assert.ok(p.slice(forstaUtan).every((x) => x === null))
})

test('högsta pris lägger också hem utan pris sist', () => {
  const p = filtrera(HEM, { ...TOMT, s: 'ph' }).map((h) => h.pris)
  assert.equal(p[0], 8600000)
  assert.equal(p.at(-1), null)
})

test('sortering räknas inte som ett aktivt filter', () => {
  assert.equal(aktivt({ ...TOMT, s: 'pl' }), false)
  assert.equal(aktivt({ ...TOMT, a: 'Täby Park' }), true)
})

test('en sparad sökning beskrivs i ord', () => {
  assert.equal(
    beskriv({ ...TOMT, st: 'salu', a: 'Täby Park', r: '4', m: '50', p: '4000000' }),
    'Till salu, Täby Park, minst 4 rum, minst 50 m², högst 4 miljoner',
  )
})

test('filtret överlever resan till adressfältet och tillbaka', () => {
  const f = { st: 'snart', q: 'park & gård', a: 'Täby Park', r: '2', m: '35', p: '5000000', s: 'ph' }
  assert.deepEqual(franUrl(new URLSearchParams(tillUrl(f))), f)
})

test('ett tomt filter ger en ren adress', () => {
  assert.equal(tillUrl(TOMT), '')
})

test('okända värden i adressen ignoreras', () => {
  assert.deepEqual(franUrl(new URLSearchParams('status=såld&rum=abc&pris=-1&sortera=x')), TOMT)
})
