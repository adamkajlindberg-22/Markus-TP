import { test } from 'node:test'
import assert from 'node:assert/strict'
import { brev, lasAnmalan, type SparadAnmalan } from '../../lib/anmalan.ts'

const ID = '10000000-0000-4000-8000-000000000001'
const BRA = {
  id: ID, typ: 'visning', hem: 'stationsvagen-12', namn: ' Eva Test ', epost: ' Eva@Example.test ', telefon: '',
  meddelande: 'När kan jag komma?\n', samtycke: true,
}
const fel = (d: object) => {
  const svar = lasAnmalan({ ...BRA, ...d })
  return 'fel' in svar ? Object.keys(svar.fel) : []
}

test('en ifylld anmälan städas och godkänns', () => {
  assert.deepEqual(lasAnmalan(BRA), {
    anmalan: {
      id: ID, typ: 'visning', hem: 'stationsvagen-12', namn: 'Eva Test', epost: 'Eva@Example.test', telefon: null,
      meddelande: 'När kan jag komma?', visning: null, rattar: [],
    },
  })
})

test('bara riktiga id följer med som tidigare försök', () => {
  const svar = lasAnmalan({ ...BRA, rattar: [ID, 'x', 5, null] })
  assert.deepEqual('anmalan' in svar && svar.anmalan.rattar, [ID])
  assert.deepEqual(fel({ rattar: 'x' }), [])
})

test('varje fält som saknas får ett eget besked', () => {
  assert.deepEqual(fel({ namn: ' ' }), ['namn'])
  assert.deepEqual(fel({ meddelande: '\n' }), ['meddelande'])
  assert.deepEqual(fel({ samtycke: false }), ['samtycke'])
  assert.deepEqual(fel({ samtycke: 'false' }), ['samtycke'])
  assert.deepEqual(fel({ epost: '', telefon: '' }), ['epost'])
  assert.deepEqual(fel({ namn: '', epost: '', meddelande: '', samtycke: false }), ['namn', 'epost', 'meddelande', 'samtycke'])
})

test('mejl eller telefon räcker, men det som fylls i måste gå att använda', () => {
  assert.deepEqual(fel({ epost: '', telefon: '070-123 45 67' }), [])
  assert.deepEqual(fel({ epost: '', telefon: '+46 (0)70 123 45 67' }), [])
  for (const epost of ['eva', 'eva@', 'eva@test', 'e va@example.test', 'eva@example.test, ali@example.test', `${'x'.repeat(250)}@example.test`]) {
    assert.deepEqual(fel({ epost }), ['epost'], epost)
  }
  for (const telefon of ['ring mig', '12345', '070-123 45 67 efter fem']) assert.deepEqual(fel({ telefon }), ['telefon'], telefon)
})

test('för långa texter och okända typer stoppas', () => {
  assert.deepEqual(fel({ namn: 'x'.repeat(121) }), ['namn'])
  assert.deepEqual(fel({ meddelande: 'x'.repeat(8001) }), ['meddelande'])
  for (const v of [null, 'x', [], { ...BRA, typ: 'annat' }, { ...BRA, id: '1' }, { ...BRA, hem: 5 }]) {
    assert.deepEqual(lasAnmalan(v), { fel: {} }, JSON.stringify(v))
  }
})

const sparad = (d: Partial<SparadAnmalan> = {}): SparadAnmalan => ({
  id: ID, typ: 'visning', hem: 'Stationsvägen 12', slug: 'stationsvagen-12', visning: null, namn: 'Eva Test', epost: 'eva@example.test',
  telefon: '070-123 45 67', meddelande: 'När kan jag komma?', skapad: new Date('2026-12-27T13:05:00Z'), ...d,
})

test('mejlet till Markus har allt som behövs för att svara', () => {
  const b = brev(sparad(), 'https://sidan.test')
  assert.equal(b.amne, 'Visningsförfrågan: Stationsvägen 12, från Eva Test')
  assert.equal(b.svara, 'eva@example.test')
  for (const del of ['Namn: Eva Test', 'Mejl: eva@example.test', 'Telefon: 070-123 45 67', 'https://sidan.test/hem/stationsvagen-12', 'När kan jag komma?', '27 december 2026 kl. 14.05']) {
    assert.ok(b.text.includes(del), del)
  }
})

test('mejlet utelämnar det som saknas', () => {
  const b = brev(sparad({ typ: 'vardering', hem: null, slug: null, epost: null }), 'https://sidan.test')
  assert.equal(b.amne, 'Värdering, från Eva Test')
  assert.equal(b.svara, undefined)
  assert.ok(!/null|undefined|Mejl:|Hem:/.test(b.text))
})

test('radbrytningar i namnet kan inte lägga till något i ämnesraden', () => {
  assert.ok(!/[\r\n]/.test(brev(sparad({ namn: 'Eva\r\nBcc: alla@example.test' }), 'https://sidan.test').amne))
})

test('en vald visningstid följer med och står i mejlet', () => {
  const last = lasAnmalan({ ...BRA, visning: ID })
  assert.equal('anmalan' in last && last.anmalan.visning, ID)
  assert.deepEqual(lasAnmalan({ ...BRA, visning: 'x' }), { fel: {} })
  assert.match(brev(sparad({ visning: new Date('2027-01-14T16:00:00Z') }), 'https://sidan.test').text, /Vald visning: 14 januari kl\. 17\.00/)
})
