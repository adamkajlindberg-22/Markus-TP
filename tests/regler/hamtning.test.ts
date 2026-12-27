import { test } from 'node:test'
import assert from 'node:assert/strict'
import { granska, skillnad, type Kallhem } from '../../lib/hamtning.ts'

const hem = (nr: number, falt: Kallhem['falt'] = {}): Kallhem => ({
  kallId: `obj${nr}`,
  lank: `https://www.maklarringen.se/x-obj${nr}`,
  falt: { titel: `Gatan ${nr}`, status: 'salu', pris: 3_000_000, ...falt },
  bilder: [],
  visningar: [],
})
const manga = (n: number) => Array.from({ length: n }, (_, i) => hem(i + 1))
const kanda = (n: number) => manga(n).map((h) => h.kallId)

test('en rimlig hämtning godkänns, även om ett par hem saknas eller är nya', () => {
  assert.equal(granska(manga(19), kanda(19)), null)
  assert.equal(granska(manga(16), kanda(19)), null)
  assert.equal(granska(manga(25), kanda(19)), null)
  assert.equal(granska(manga(3), []), null)
})

test('en tom eller halv sida stoppas', () => {
  assert.match(granska([], kanda(19))!, /inga hem/)
  assert.match(granska(manga(8), kanda(19))!, /bara 8 av 19/)
})

test('ett hem med orimliga uppgifter stoppar allt och namnges', () => {
  for (const [falt, vad] of [
    [{ titel: '' }, /namn/],
    [{ pris: 499 }, /pris/],
    [{ pris: Number.NaN }, /pris/],
    [{ boarea: -1 }, /boarea/],
    [{ status: 'okänd' as never }, /status/],
    [{ rubrik: 'x'.repeat(5000) }, /rubrik/],
    [{ beskrivning: 'text' as never }, /beskrivning/],
  ] as const) {
    const fel = granska([...manga(5), hem(6, falt)], [])
    assert.match(fel ?? 'inget fel', vad)
  }
  assert.match(granska([hem(1), hem(1)], [])!, /två gånger/)
  assert.match(granska([{ ...hem(1), lank: 'https://exempel.test/obj1' }], [])!, /länk/)
})

test('bara det som har ändrats hos källan sedan sist följer med', () => {
  const nu = hem(1, { pris: 2_900_000, rubrik: 'Ny rubrik', avgift: 4000 })
  const kalla = { falt: { titel: 'Gatan 1', status: 'salu', pris: 3_000_000, rubrik: 'Ny rubrik' } as const, bilder: [] }
  assert.deepEqual(skillnad(nu, kalla, []).falt, { pris: 2_900_000, avgift: 4000 })
  assert.deepEqual(skillnad(nu, kalla, ['pris']).falt, { avgift: 4000 }, 'mäklarens egna ändring gäller')
})

test('första gången behålls texterna som redan finns på sidan, men fakta uppdateras', () => {
  const nu = hem(1, { rubrik: 'Källans rubrik', beskrivning: ['Källans text'], omrade: 'Källans område' })
  assert.deepEqual(skillnad(nu, null, []).falt, { status: 'salu', pris: 3_000_000 })
})

test('en visning med orimlig tid stoppar allt', () => {
  const med = (start: string, slut: string) => granska([{ ...hem(1), visningar: [{ id: 'a', start, slut }] }], [])
  assert.equal(med('2027-01-10T12:00', '2027-01-10T13:00'), null)
  for (const [start, slut] of [['2027-01-10T12:00', '2027-01-10T11:00'], ['2027-01-10T12:00', '2027-01-14T12:00'], ['i morgon', 'sen'], ['2027-02-30T12:00', '2027-02-30T13:00']] as const)
    assert.match(med(start, slut) ?? 'inget fel', /visning/)
})

test('bara bilder som inte har funnits förut är nya', () => {
  const bild = (id: string) => ({ id, url: `https://bild.test/${id}`, typ: 'foto' as const })
  const nu = { ...hem(1), bilder: [bild('a'), bild('b')] }
  assert.deepEqual(skillnad(nu, { falt: {}, bilder: ['a', 'borttagen'] }, []).bilder, [bild('b')])
  assert.deepEqual(skillnad(nu, null, []).bilder, [], 'första gången finns bilderna redan på sidan')
  assert.deepEqual(skillnad(nu, null, [], { saknarBilder: true }).bilder.length, 2)
})
