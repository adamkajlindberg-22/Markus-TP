import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nyAdress } from '../../lib/gamla-lankar.ts'
import { kortklass } from '../../lib/rutnat.ts'
import { husPaKartan, nalNamn, nalText, rubrikForHus, utanHus } from '../../lib/kvarter.ts'
import { mejl, mejllank } from '../../lib/mejl.ts'
import { hemJsonLd } from '../../lib/strukturerad-data.ts'
import { HEM, hem } from '../stod/hem.ts'

test('gamla adresser leder till de nya', () => {
  assert.equal(nyAdress('#hem-boulevarden-21-fyra'), '/hem/boulevarden-21-fyra')
  assert.equal(nyAdress('#svep'), '/svep')
  assert.equal(nyAdress('#sparat'), '/sparat')
  assert.equal(nyAdress('#konto'), '/konto')
})

test('avsnitt som finns kvar på startsidan flyttar inte besökaren', () => {
  for (const h of ['', '#', '#till-salu', '#kvarteret', '#salja', '#om', '#nagot-annat']) assert.equal(nyAdress(h), null)
})

test('en gammal adress kan inte peka ut från sidan', () => {
  assert.equal(nyAdress('#hem-//ond.se/x'), '/hem/%2F%2Fond.se%2Fx')
  assert.equal(nyAdress('#hem-%E0%A4%A'), null)
})

test('sista raden i listan blir aldrig halv', () => {
  const rad = (n: number) => Array.from({ length: n }, (_, i) => kortklass(i, n))
  assert.deepEqual(rad(19).slice(-3), ['', 'w6', 'w6'])
  assert.equal(rad(6).at(-1), 'w12')
  assert.equal(rad(8).at(-1), 'w12')
  assert.deepEqual(rad(5), ['', '', '', '', ''])
  assert.deepEqual(rad(4), ['', '', '', ''])
})

const HUS = [
  { slug: 'boulevarden-21-27', form: 'M0 0Z', nalX: 0, nalY: 0, lageUngefarligt: false },
  { slug: 'tomt-hus', form: 'M0 0Z', nalX: 0, nalY: 0, lageUngefarligt: false },
]

test('bara hus med hem till salu lyser', () => {
  const h = husPaKartan(HUS, HEM)
  assert.deepEqual(h.map((x) => x.slug), ['boulevarden-21-27'])
  assert.deepEqual(h[0]!.hem.map((x) => x.slug), ['boulevarden-27', 'boulevarden-21-fyra', 'boulevarden-21-tva'])
})

test('nål och rubrik beskriver hemmen i huset', () => {
  const tre = ['parkallen-3-van-2', 'parkallen-13', 'parkallen-3-van-3'].map(hem)
  assert.equal(nalText(tre), 'Parkallén, 3 hem')
  assert.equal(rubrikForHus(tre), 'Parkallén 3 och Parkallén 13')
  assert.equal(nalText([hem('vintergaloppsgatan-9')]), 'Vintergaloppsg. 9')
})

test('hem i Täby Park som inte är utritade glöms inte bort', () => {
  assert.deepEqual(utanHus(HEM).map((h) => h.slug), ['taby-park-hogst-upp'])
})

test('meddelandet om ett hem till salu frågar efter visning, och går att skicka som mejl i stället', () => {
  const m = mejl('hem', { hem: hem('stationsvagen-12') })
  assert.equal(m.rubrik, 'Boka visning')
  assert.equal(m.amne, 'Visning av Stationsvägen 12')
  assert.deepEqual([m.typ, m.hem], ['visning', 'stationsvagen-12'])
  assert.match(m.text, /När kan jag komma på visning\?/)
  const lank = decodeURIComponent(mejllank(m, 'Hej & hå', 'Eva'))
  assert.equal(lank, 'mailto:markus.lindhe@maklarringen.se?subject=Visning av Stationsvägen 12&body=Hej & hå\n\nHälsningar\nEva')
})

test('meddelandet om vad man söker tar med önskemålen', () => {
  const m = mejl('wish', { profil: { name: 'Eva', rmin: '3', max: '5000000', feats: ['Balkong'] } })
  assert.match(m.text, /Minst 3 rum\nHögst 5\u00a0000\u00a0000\u00a0kr\nViktigt: balkong/)
  assert.equal(m.typ, 'onskemal')
})

test('strukturerad data innehåller bara uppgifter som finns', () => {
  const med = hemJsonLd({ ...hem('stationsvagen-12'), bilder: ['/a.webp'], rubrik: 'Rubrik' }, 'https://exempel.se')
  assert.equal(med['@type'], 'RealEstateListing')
  assert.equal(med.url, 'https://exempel.se/hem/stationsvagen-12')
  assert.equal(med.offers?.price, 4995000)
  assert.equal(med.mainEntity.address.streetAddress, 'Stationsvägen 12')
  const utan = hemJsonLd({ ...hem('taby-park-hogst-upp'), bilder: [], rubrik: null }, 'https://exempel.se')
  assert.equal('offers' in utan, false)
  assert.equal('streetAddress' in utan.mainEntity.address, false)
})

test('nålens upplästa namn börjar med texten som syns, så att röststyrning hittar den', () => {
  const ett = [hem('norra-parkpromenaden-37')]
  assert.equal(nalNamn(ett), 'N. Parkpromenaden 37, 1 hem')
  const flera = [hem('parkallen-3-van-2'), hem('parkallen-13'), hem('parkallen-3-van-3')]
  assert.equal(nalNamn(flera), 'Parkallén, 3 hem: Parkallén 3, Parkallén 13')
})
