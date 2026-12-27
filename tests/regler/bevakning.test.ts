import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bevakningsbrev, varforPassar } from '../../lib/bevakning.ts'
import { TOMT } from '../../lib/filter.ts'
import { hem, pahittat } from '../stod/hem.ts'

const nytt = pahittat({ slug: 'testgatan-1', titel: 'Testgatan 1', omrade: 'Täby Park', rum: 3, boarea: 75, pris: 4_500_000, egenskaper: ['Balkong'] })
const gillade = [
  pahittat({ slug: 'a', omrade: 'Täby Park', rum: 3, boarea: 72, egenskaper: ['Balkong'] }),
  pahittat({ slug: 'b', omrade: 'Täby Park', rum: 3, boarea: 78, egenskaper: ['Balkong'] }),
  pahittat({ slug: 'c', omrade: 'Täljö', rum: 5, boarea: 140, egenskaper: [] }),
]

test('ett hem som stämmer med en bevakad sökning får sökningen som förklaring', () => {
  assert.deepEqual(varforPassar(nytt, { sokningar: [{ ...TOMT, a: 'Täby Park', r: '3' }], smak: null }), ['Stämmer med din sökning: Täby Park, 3 rum'])
  assert.deepEqual(varforPassar(nytt, { sokningar: [{ ...TOMT, r: '2' }], smak: null }), [])
})

test('ett hem som liknar de gillade får dragen som förklaring', () => {
  assert.deepEqual(varforPassar(nytt, { sokningar: [], smak: { gillade, nej: [], profil: null } }), [
    'Liknar hem du har gillat: balkong, 3 rum, Täby Park, lagom stort för dig',
  ])
})

test('ett enda gemensamt drag räcker inte', () => {
  const annat = pahittat({ omrade: 'Täby Park', rum: 1, boarea: 30, egenskaper: [] })
  assert.deepEqual(varforPassar(annat, { sokningar: [], smak: { gillade, nej: [], profil: null } }), [])
})

test('smaken kräver minst tre gillade hem, precis som i svepet', () => {
  assert.deepEqual(varforPassar(nytt, { sokningar: [], smak: { gillade: gillade.slice(0, 2), nej: [], profil: null } }), [])
})

test('ett hem över budget eller med för få rum mejlas inte ut för smakens skull', () => {
  for (const profil of [{ max: '4000000' }, { rmin: '4' }]) {
    assert.deepEqual(varforPassar(nytt, { sokningar: [], smak: { gillade, nej: [], profil } }), [])
  }
})

test('mejlet säger vilket hem, varför och hur man stänger av', () => {
  const b = bevakningsbrev([{ hem: hem('boulevarden-51'), varfor: ['Stämmer med din sökning: Täby Park'] }], 'https://sidan.test', 'nyckeln')
  assert.equal(b.amne, 'Nytt hem som passar dig: Boulevarden 51')
  for (const text of ['Boulevarden 51', 'Stämmer med din sökning: Täby Park', 'https://sidan.test/hem/boulevarden-51', 'https://sidan.test/avregistrera?n=nyckeln']) {
    assert.ok(b.text.includes(text), text)
    assert.ok(b.html.includes(text), text)
  }
  assert.equal(b.avregistrera, 'https://sidan.test/api/avregistrera?n=nyckeln')
})

test('bilden i mejlet går genom bildtjänsten, så att program som inte visar webp får jpeg', () => {
  const h = hem('boulevarden-51')
  const { html } = bevakningsbrev([{ hem: h, varfor: [] }], 'https://sidan.test', 'nyckeln')
  const adress = new URL(/<img src="([^"]+)"/.exec(html)![1]!.replaceAll('&amp;', '&'))
  assert.equal(adress.origin + adress.pathname, 'https://sidan.test/_next/image')
  assert.equal(adress.searchParams.get('url'), h.bild!.fil)
})

test('flera hem samlas i ett mejl', () => {
  const b = bevakningsbrev(
    ['boulevarden-51', 'boulevarden-46'].map((s) => ({ hem: hem(s), varfor: ['x'] })),
    'https://sidan.test',
    'n',
  )
  assert.equal(b.amne, '2 nya hem som passar dig')
  assert.ok(b.text.includes('Boulevarden 46'))
})

test('text från hemmen kan inte bli kod i mejlet', () => {
  const b = bevakningsbrev([{ hem: pahittat({ titel: '<b>Hem</b>' }), varfor: ['"><script>'] }], 'https://sidan.test', 'n')
  assert.ok(!b.html.includes('<script>'))
  assert.ok(!b.html.includes('<b>Hem</b>'))
})
