import { test } from 'node:test'
import assert from 'node:assert/strict'
import { altText, andradeFalt, lasFalt, lasVisning, skapaSlug, tillFormular } from '../../lib/maklare.ts'

const falt = (v: Record<string, unknown>) => {
  const last = lasFalt(v)
  if ('fel' in last) throw new Error(JSON.stringify(last.fel))
  return last.falt
}
const fel = (v: Record<string, unknown>) => {
  const last = lasFalt(v)
  return 'fel' in last ? last.fel : {}
}

test('tal kan skrivas som man brukar', () => {
  assert.deepEqual(falt({ pris: '4 995 000 kr', boarea: '62,5 m²', rum: '2,5', avgift: '3.450' }), { pris: 4995000, boarea: 62.5, rum: 2.5, avgift: 3450 })
  assert.deepEqual(falt({ pris: '4\u00a0995\u00a0000', boarea: '62.5' }), { pris: 4995000, boarea: 62.5 })
  assert.deepEqual(falt({ pris: '', rum: ' ' }), { pris: null, rum: null })
})

test('ett tal som inte går att läsa eller är orimligt ger besked vid fältet', () => {
  assert.match(fel({ pris: 'fem miljoner' }).pris!, /siffror/)
  assert.match(fel({ rum: '45' }).rum!, /högst 30/)
  assert.match(fel({ pris: '4,9' }).pris!, /hela kronor/i)
  assert.match(fel({ pris: '0' }).pris!, /större än 0/)
  assert.match(fel({ pris: '4995' }).pris!, /hela priset/)
})

test('adress, område och boendeform måste finnas', () => {
  assert.deepEqual(Object.keys(fel({ titel: ' ', omrade: '', boendeform: '' })), ['titel', 'omrade', 'boendeform'])
  assert.deepEqual(fel({ rubrik: '' }), {})
})

test('texten delas i stycken och höjdpunkterna i rader', () => {
  assert.deepEqual(falt({ beskrivning: 'Ett\nsamma stycke\n\n\n Två \r\n\r\nTre', hojdpunkter: ' Balkong \n\nHiss' }), {
    beskrivning: ['Ett samma stycke', 'Två', 'Tre'],
    hojdpunkter: ['Balkong', 'Hiss'],
  })
})

test('okända fält och värden släpps inte igenom', () => {
  assert.deepEqual(falt({ roll: 'agent', kall_id: 'x', publicerad: 'now' }), {})
  assert.ok(fel({ status: 'uthyrd' }).status)
  assert.ok(fel({ egenskaper: 'Balkong' }).egenskaper)
  assert.deepEqual(falt({ egenskaper: ['Balkong', 'Balkong', ' '] }), { egenskaper: ['Balkong'] })
})

test('formuläret kan läsas tillbaka utan att något ändras', () => {
  const h = {
    titel: 'Testgatan 1', tillagg: null, omrade: 'Täby Park', boendeform: 'Villa', status: 'snart', hus: null, rum: 2.5, boarea: null,
    biarea: null, tomt: null, pris: 4995000, franPris: false, avgift: null, avgiftKommentar: null, drift: null, hyrkop: true,
    visaKalkyl: true, rubrik: null, beskrivning: ['Ett', 'Två'], hojdpunkter: ['A', 'B'], egenskaper: ['Balkong'], medmaklare: null,
    bildnotis: null,
  }
  const f = tillFormular(h as never)
  assert.deepEqual([f.pris, f.rum, f.beskrivning], ['4 995 000', '2,5', 'Ett\n\nTvå'])
  assert.deepEqual(falt(f), h)
  assert.deepEqual(andradeFalt(f, { ...f, pris: '5 000 000' }), { pris: '5 000 000' })
  assert.deepEqual(andradeFalt(f, structuredClone(f)), {})
})

test('hemmets adress på sidan blir läsbar och krockar inte', () => {
  assert.equal(skapaSlug('Åkerbyvägen 12 B, våning 3', []), 'akerbyvagen-12-b-vaning-3')
  assert.equal(skapaSlug('Boulevarden 51', ['boulevarden-51', 'boulevarden-51-2']), 'boulevarden-51-3')
  assert.equal(skapaSlug('!!!', []), 'hem')
  assert.ok(skapaSlug('a'.repeat(300), []).length <= 80)
})

test('rummet ger bildens beskrivning, men en egen beskrivning går före', () => {
  assert.equal(altText('Kök', '', 'Boulevarden 51'), 'Kök, Boulevarden 51')
  assert.equal(altText('Kök', ' Köket med ö ', 'Boulevarden 51'), 'Köket med ö')
  assert.equal(altText('', '', 'Boulevarden 51'), '')
  assert.equal(altText('Annat', '', 'Boulevarden 51'), '', 'Annat säger inget om bilden')
})

test('en visning kräver dag och tider i rätt ordning', () => {
  const idag = '2027-01-10'
  const v = (x: object) => lasVisning({ dag: '2027-01-14', fran: '17:00', till: '17:30', platser: '', ...x }, idag)
  assert.deepEqual(v({}), { visning: { dag: '2027-01-14', fran: '17:00', till: '17:30', platser: null } })
  assert.deepEqual(v({ platser: '8' }), { visning: { dag: '2027-01-14', fran: '17:00', till: '17:30', platser: 8 } })
  const f = (x: object) => Object.keys((v(x) as { fel: object }).fel)
  assert.deepEqual(f({ dag: '' }), ['dag'])
  assert.deepEqual(f({ dag: '2027-02-31' }), ['dag'])
  assert.deepEqual(f({ dag: '2027-01-09' }), ['dag'])
  assert.deepEqual(f({ till: '17:00' }), ['till'])
  assert.deepEqual(f({ platser: 'många' }), ['platser'])
  assert.deepEqual(f({ platser: '0' }), ['platser'])
})
