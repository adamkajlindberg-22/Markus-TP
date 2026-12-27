import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kr, namn, pris, storlek, undertext } from '../../lib/format.ts'
import { hem, pahittat } from '../stod/hem.ts'

test('kronor skrivs med hårda mellanslag så att beloppet inte bryts', () => {
  assert.equal(kr(4995000), '4\u00a0995\u00a0000\u00a0kr')
})

test('ett hem utan pris får texten Pris ej angivet', () => {
  assert.equal(pris(hem('boulevarden-27')), 'Pris ej angivet')
})

test('ett från-pris skrivs med Från', () => {
  assert.equal(pris(hem('toftesta-by-39')), 'Från 914\u00a0934\u00a0kr')
})

test('storleken skrivs med decimalkomma', () => {
  assert.equal(storlek(hem('boulevarden-51')), '2 rum, 68,5 m²')
})

test('storleken tar med tomten och hoppar över det som saknas', () => {
  assert.equal(storlek(hem('taljo-ringvag-47')), '142 m², tomt 4\u00a0490 m²')
})

test('korta tillägg hör till namnet, långa gör det inte', () => {
  assert.equal(namn(hem('boulevarden-21-fyra')), 'Boulevarden 21, fyran')
  assert.equal(namn(hem('taby-park-hogst-upp')), 'Högst upp i Täby Park')
})

test('ett hem utan storlek visar boendeformen i stället', () => {
  assert.equal(undertext(hem('brf-lottingelund-1')), 'Nybyggnadsprojekt, Löttingelund')
  assert.equal(undertext(pahittat({ rum: 2, boarea: 50 })), '2 rum, 50 m², Täby Park')
})
