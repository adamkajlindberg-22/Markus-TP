import assert from 'node:assert/strict'
import { test } from 'node:test'
import { farger, klockslag, minutNu, skede, solbana, solen, soltider, tidpunkt } from '../../lib/dygn.ts'
import { KARTA } from '../../lib/kvarter.ts'

const minuter = (kl: string) => {
  const [t, m] = kl.split('.').map(Number)
  return t! * 60 + m!
}
const nara = (a: number, b: number, hogst: number) => assert.ok(Math.abs(a - b) <= hogst, `${a} ska vara nära ${b}`)

test('soltiderna stämmer även dagarna då klockan ställs om', () => {
  // Dagen före och efter ska bara skilja sig någon minut från omställningsdagen, bortsett från timmen.
  const pa = (dag: string) => soltider(dag)
  for (const [dag, efter] of [['2026-03-29', '2026-03-30'], ['2026-10-25', '2026-10-26']] as const) {
    assert.ok(Math.abs(pa(dag).upp - pa(efter).upp) < 5, `${dag} upp ${klockslag(pa(dag).upp)}`)
    assert.ok(Math.abs(pa(dag).ner - pa(efter).ner) < 5, `${dag} ner ${klockslag(pa(dag).ner)}`)
  }
})

test('klockslaget i Täby blir rätt tidpunkt både sommar och vinter', () => {
  assert.equal(new Date(tidpunkt('2026-12-27', minuter('14.30'))).toISOString(), '2026-12-27T13:30:00.000Z')
  assert.equal(new Date(tidpunkt('2026-06-21', minuter('14.30'))).toISOString(), '2026-06-21T12:30:00.000Z')
  // Dagen då klockan ställs om.
  assert.equal(new Date(tidpunkt('2026-03-29', minuter('1.00'))).toISOString(), '2026-03-29T00:00:00.000Z')
  assert.equal(new Date(tidpunkt('2026-03-29', minuter('12.00'))).toISOString(), '2026-03-29T10:00:00.000Z')
})

test('tiden just nu räknas i svensk tid, oavsett var besökaren är', () => {
  assert.deepEqual(minutNu(Date.parse('2026-06-21T22:15:00Z')), { dag: '2026-06-22', minut: 15 })
  assert.equal(klockslag(15), '0.15')
  assert.equal(klockslag(870), '14.30')
})

test('solen går upp och ner ungefär som i almanackan för Stockholm', () => {
  for (const [dag, upp, ner] of [
    ['2026-12-21', '8.43', '14.48'],
    ['2026-06-21', '3.31', '22.08'],
    ['2026-03-20', '5.50', '18.01'],
  ] as const) {
    const s = soltider(dag)
    nara(s.upp, minuter(upp), 6)
    nara(s.ner, minuter(ner), 6)
  }
})

test('solen står i söder mitt på dagen, högt på sommaren och lågt på vintern', () => {
  const vinter = solen(tidpunkt('2026-12-21', minuter('11.46')))
  nara(vinter.riktning, 180, 2)
  nara(vinter.hojd, 7.1, 0.5)
  const sommar = solen(tidpunkt('2026-06-21', minuter('12.50')))
  nara(sommar.riktning, 180, 3)
  nara(sommar.hojd, 54, 0.5)
  nara(solen(tidpunkt('2026-03-20', minuter('6.05'))).riktning, 90, 5)
})

test('dygnet delas i morgon, dag, skymning och natt', () => {
  const vid = (dag: string, kl: string) => skede(tidpunkt(dag, minuter(kl)))
  assert.deepEqual(['3.00', '8.15', '11.45', '15.00', '22.00'].map((kl) => vid('2026-12-27', kl)), ['natt', 'morgon', 'dag', 'skymning', 'natt'])
  assert.deepEqual(['3.15', '13.00', '22.20'].map((kl) => vid('2026-06-21', kl)), ['morgon', 'dag', 'skymning'])
})

const ljushet = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const kontrast = (a: string, b: string) => {
  const [x, y] = [ljushet(a), ljushet(b)].sort((p, q) => q - p)
  return (x! + 0.05) / (y! + 0.05)
}

test('text och upplysta fönster går att se vid alla tider på dygnet', () => {
  for (let hojd = -40; hojd <= 60; hojd += 0.25) {
    const f = farger(hojd)
    for (const [a, b, minst] of [
      ['text', 'mark', 7],
      ['dampad', 'mark', 4.5],
      ['fokus', 'mark', 3],
      ['nal', 'mark', 3],
      ['nal', 'naltext', 4.5],
      ['ljus', 'husvagg', 3],
      ['ljus', 'husskugga', 3],
    ] as const) {
      assert.ok(kontrast(f[a], f[b]) >= minst, `${a} mot ${b} vid solhöjd ${hojd}: ${kontrast(f[a], f[b]).toFixed(2)}`)
    }
  }
})

test('husen med hem till salu sticker ut från de andra husen även mitt på dagen', () => {
  const f = farger(30)
  assert.ok(kontrast(f.husvagg, f.vagg) >= 3)
  assert.ok(kontrast(f.husvagg, f.mark) >= 3)
})

test('solbanan ryms på kartan och följer bara solen medan den är uppe', () => {
  for (const dag of ['2026-12-21', '2026-03-20', '2026-06-21']) {
    const bana = solbana(dag)
    assert.ok(bana.length > 10)
    for (const p of bana) {
      assert.ok(p.x >= KARTA.x && p.x <= KARTA.x + KARTA.bredd, `${dag} x ${p.x}`)
      assert.ok(p.y >= KARTA.y && p.y <= KARTA.y + KARTA.hojd, `${dag} y ${p.y}`)
    }
  }
  // Öster ligger åt höger på kartan och väster åt vänster.
  const vinter = solbana('2026-12-21')
  assert.ok(vinter[0]!.x > vinter.at(-1)!.x)
})
