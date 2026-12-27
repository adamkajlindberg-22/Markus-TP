import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hamtfel, granska } from '../../lib/hamtning.ts'
import { MEJL } from '../../lib/kontakt.ts'
import { lasHemmen, tolkaHem, tolkaLista } from '../../lib/maklarringen.ts'

// Påhittade hem i samma form som Mäklarringens sidor.
const sida = (pageType: string, pageData: unknown, lankar: string[] = []) =>
  `<html><body>${lankar.map((l) => `<a href="${l}">Hem</a>`).join('')}<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
    props: { pageProps: { pageType, pageData } },
  })}</script></body></html>`
const sv = (value: string) => [{ _key: 'sv', language: 'sv', value }, { _key: 'en', language: 'en', value: 'English' }]
const lank = (id: string, form = 'bostadsratt') => `/maklare/taby/${form}/taby/taby/taby-park/exempelvagen-1-ml-${id.toLowerCase()}`
const lista = (ids: string[], mer: object = {}, lankar = ids.map((id) => lank(id))) =>
  sida('BrokerPage', { EmailAddress: MEJL, ObjectsCount: ids.length, Objects: ids.map((_id) => ({ _id })), ...mer }, lankar)
const bild = (_key: string, OrderNumber: number, mer: object = {}) => ({
  _key, OrderNumber, Category: '', Text: null, ShowImageOnInternet: true, Url: `https://api.maklarringen.se/images/${_key}`, ...mer,
})
const visning = (id: string, startTime: string, endTime: string, mer: object = {}) => ({
  id, startTime, endTime, showOnInternet: true, participants: [{ _key: 'x', name: 'Hemlig Besökare' }], ...mer,
})
const HEM = {
  VitecId: 'OBJ1', StreetAddress: 'EXEMPELVÄGEN 1B, VÅN 2/4', AreaName: 'ROSLAGS NÄSBY', Status: '3', NewConstruction: false, Price: 4995000,
  PriceText: 'utgångspris', Rooms: 3, LivingSpace: 78.5, MonthlyFee: 5534, SumOperationCost: 0, LeasePurchase: null,
  SaleHeadline: sv('  En rubrik! '), LongSaleDescription: sv('Första\r\nstycket.\r\n\r\nAndra stycket.\r\n\r\n'),
  AccordionsData: { SmallOverview: [{ title: 'Biarea', text: 0 }, { title: 'Tomtarea', text: 4490 }] },
  Images: [], Viewings: [],
}
const NU = new Date('2027-01-10T11:30:00Z') // 12.30 i Sverige
const tolka = (mer: object = {}, l = lank('OBJ1')) => tolkaHem(sida('ObjectPresentationPage', { ...HEM, ...mer }), { kallId: 'obj1', lank: `https://www.maklarringen.se${l}` }, NU)

test('uppgifterna om ett hem läses, och det som inte står utelämnas', () => {
  const h = tolka()
  assert.deepEqual(h.falt, {
    titel: 'Exempelvägen 1B, vån 2/4', omrade: 'Roslags Näsby', boendeform: 'Bostadsrätt', status: 'salu', pris: 4995000, franPris: false,
    rum: 3, boarea: 78.5, tomt: 4490, avgift: 5534, hyrkop: false, rubrik: 'En rubrik!', beskrivning: ['Första stycket.', 'Andra stycket.'],
  })
  assert.equal(granska([h], []), null)
  const tomt = tolka({ Price: 0, PriceText: ' ', Rooms: null, LivingSpace: null, MonthlyFee: null, SaleHeadline: null, LongSaleDescription: null, AccordionsData: null }).falt
  assert.deepEqual(Object.keys(tomt), ['titel', 'omrade', 'boendeform', 'status', 'franPris', 'hyrkop'])
})

test('rader med plus är höjdpunkter, och den korta texten används när den långa saknas', () => {
  const plus = '+ Högst upp\r\n+  Balkong\r\n\r\nVälkommen hit.\r\n\r\nTvå plus två + ett.'
  const vantat = [['Högst upp', 'Balkong'], ['Välkommen hit.', 'Två plus två + ett.']]
  for (const mer of [{ LongSaleDescription: sv(plus) }, { LongSaleDescription: null, ShortSaleDescription: sv(plus) }, { LongSaleDescription: sv(plus), ShortSaleDescription: sv('Kort') }]) {
    const { hojdpunkter, beskrivning } = tolka(mer).falt
    assert.deepEqual([hojdpunkter, beskrivning], vantat)
  }
})

test('status, hyrköp, från-pris och boendeform översätts, och en okänd status lämnas orörd', () => {
  for (const [Status, NewConstruction, vantat] of [
    ['2', false, 'snart'], ['11', false, 'snart'], ['3', false, 'salu'], ['3', true, 'ny'], ['12', true, 'ny'], ['4', true, 'sald'], ['10', false, 'sald'], ['8', false, undefined],
  ] as const) assert.equal(tolka({ Status, NewConstruction }).falt.status, vantat, Status)
  const f = tolka({ PriceText: 'Från', LeasePurchase: true }, lank('OBJ1', 'agarlagenhet')).falt
  assert.deepEqual([f.franPris, f.hyrkop, f.boendeform], [true, true, 'Ägarlägenhet'])
  assert.equal(tolka({}, lank('OBJ1', 'slott')).falt.boendeform, undefined)
  assert.equal(tolka({ StreetAddress: 'Täljö ringväg 47' }).falt.titel, 'Täljö ringväg 47')
})

test('bilderna kommer i ordning, planritningar känns igen och AI-bilder märks', () => {
  const h = tolka({ Images: [
    bild('C', 3, { Category: 'Planritningar' }), bild('A', 1, { Text: 'AI Styling' }), bild('B', 2), bild('X', 4, { ShowImageOnInternet: false }), bild('D', 5, { Text: 'Planritning' }),
  ] })
  assert.deepEqual(h.bilder.map((b) => [b.id, b.typ]), [['A', 'foto'], ['B', 'foto'], ['C', 'planritning'], ['D', 'planritning']])
  assert.equal(h.falt.bildnotis, 'Minst en bild är bearbetad med AI.')
  assert.equal(tolka({ Images: [bild('A', 1, { Text: 'Aila park' })] }).falt.bildnotis, undefined)
})

test('bara kommande visningar med klockslag följer med, i svensk tid och utan besökarnas namn', () => {
  const h = tolka({ Viewings: [
    visning('forbi', '2027-01-10T11:00:00.000Z', '2027-01-10T12:00:00.000Z'),
    visning('pagar', '2027-01-10T12:00:00.000Z', '2027-01-10T13:00:00.000Z'),
    visning('juli', '2027-07-01T17:00:00.000Z', '2027-07-01T17:30:00.000Z'),
    visning('utan-tid', '2027-02-01T00:00:00.000Z', '2027-02-01T00:00:00.000Z'),
    visning('dold', '2027-02-02T12:00:00.000Z', '2027-02-02T13:00:00.000Z', { showOnInternet: false }),
  ] })
  assert.deepEqual(h.visningar, [
    { id: 'pagar', start: '2027-01-10T12:00', slut: '2027-01-10T13:00' },
    { id: 'juli', start: '2027-07-01T17:00', slut: '2027-07-01T17:30' },
  ])
  assert.doesNotMatch(JSON.stringify(h), /Hemlig/)
})

test('listan måste vara Markus egen och komplett', () => {
  assert.deepEqual(tolkaLista(lista(['OBJ1', 'OBJ26656_2'])), [
    { kallId: 'obj1', lank: `https://www.maklarringen.se${lank('OBJ1')}` },
    { kallId: 'obj26656_2', lank: `https://www.maklarringen.se${lank('OBJ26656_2')}` },
  ])
  const fel = (html: string, text: RegExp) => assert.throws(() => tolkaLista(html), (f) => f instanceof Hamtfel && text.test(f.message))
  fel('<html>Underhåll pågår</html>', /byggd på ett annat sätt/)
  fel('<script id="__NEXT_DATA__" type="application/json">{"props":</script>', /byggd på ett annat sätt/)
  fel(sida('ErrorPage', null), /byggd på ett annat sätt/)
  fel(lista(['OBJ1'], { EmailAddress: 'annan@example.test' }), /någon annans/)
  fel(lista(['OBJ1'], { ObjectsCount: 19 }), /bara 1 av 19/)
  fel(lista(['OBJ1'], {}, []), /länk/)
  fel(lista(['OBJ1'], { Objects: [{}] }), /byggd på ett annat sätt/)
})

test('fel sida under ett hems adress stoppar hämtningen', () => {
  for (const mer of [{ VitecId: 'OBJ2' }, { Images: null }, { Viewings: 'x' }, { StreetAddress: null }]) assert.throws(() => tolka(mer), Hamtfel, JSON.stringify(mer))
})

test('alla hem läses ett i taget, och en trasig hemsida stoppar allt', async () => {
  const last: string[] = []
  const svar = (trasig = '') => async (url: string) => {
    last.push(url)
    if (url.includes('numberOfResults')) return lista(['OBJ1', 'OBJ2'])
    if (url.endsWith(trasig || '-')) return '<html>Fel</html>'
    return sida('ObjectPresentationPage', { ...HEM, VitecId: url.endsWith('obj1') ? 'OBJ1' : 'OBJ2' })
  }
  assert.deepEqual((await lasHemmen(svar(), 0)).map((h) => h.kallId), ['obj1', 'obj2'])
  assert.equal(last.length, 3)
  await assert.rejects(lasHemmen(svar('obj2'), 0), Hamtfel)
})
