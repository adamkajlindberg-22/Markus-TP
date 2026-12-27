import assert from 'node:assert/strict'
import { test } from 'node:test'
import { kalenderfil } from '../../lib/kalender.ts'
import { hem, pahittat } from '../stod/hem.ts'

const visning = { id: '20000000-0000-4000-8000-000000000001', start: '2027-01-14T16:00:00.000Z', slut: '2027-01-14T16:30:00.000Z', fullbokad: false }
const nu = new Date('2026-12-28T08:00:00Z')
const rader = (s: string) => s.replace(/\r\n /g, '').split('\r\n')

test('visningen får rätt tid, plats och länk', () => {
  const r = rader(kalenderfil(hem('boulevarden-51'), visning, 'https://sidan.test', nu))
  for (const rad of [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'UID:20000000-0000-4000-8000-000000000001@sidan.test',
    'DTSTAMP:20261228T080000Z',
    'DTSTART:20270114T160000Z',
    'DTEND:20270114T163000Z',
    'SUMMARY:Visning: Boulevarden 51',
    'LOCATION:Boulevarden 51\\, Täby Park',
    'URL:https://sidan.test/hem/boulevarden-51',
    'END:VCALENDAR',
  ]) assert.ok(r.includes(rad), rad)
})

test('ett hem utan adress får ingen påhittad plats', () => {
  const r = rader(kalenderfil(hem('taby-park-hogst-upp'), visning, 'https://sidan.test', nu))
  assert.ok(r.includes('LOCATION:Täby Park'))
})

test('tecken med särskild betydelse skrivs om, och inga rader blir för långa', () => {
  const fil = kalenderfil(pahittat({ titel: 'Å'.repeat(60) + ', a; b\\c\nBEGIN:VEVENT' }), visning, 'https://sidan.test', nu)
  assert.ok(rader(fil).some((r) => r.startsWith('SUMMARY:') && r.endsWith('\\, a\\; b\\\\c\\nBEGIN:VEVENT')))
  for (const r of fil.split('\r\n')) assert.ok(Buffer.byteLength(r) <= 75, r)
  assert.ok(!fil.replace(/\r\n/g, '').includes('\n'))
})
