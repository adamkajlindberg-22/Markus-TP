import { kommalista, namn } from './format.ts'
import { TELEFON } from './kontakt.ts'
import type { HemKort, Visning } from './typer.ts'

const tidpunkt = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '')
const text = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')

/** Rader får vara högst 75 byte. Resten fortsätter på nästa rad efter ett mellanslag (RFC 5545). */
function vik(rad: string): string {
  const bitar = ['']
  let kvar = 75
  for (const tecken of rad) {
    const langd = Buffer.byteLength(tecken)
    if (langd > kvar) {
      bitar.push('')
      kvar = 74
    }
    bitar[bitar.length - 1] += tecken
    kvar -= langd
  }
  return bitar.join('\r\n ')
}

/** Hem som inte har fått någon adress än får bara området som plats. */
const plats = (h: HemKort) => kommalista([h.gatuadress, h.omrade])

/** Visningen som en kalenderfil. Samma visning har alltid samma UID, så att den inte läggs in två gånger. */
export function kalenderfil(h: HemKort, v: Visning, sajt: string, nu: Date): string {
  const adress = `${sajt}/hem/${h.slug}`
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Markus Lindhé//Visningar//SV',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${v.id}@${new URL(sajt).hostname}`,
    `DTSTAMP:${tidpunkt(nu)}`,
    `DTSTART:${tidpunkt(new Date(v.start))}`,
    `DTEND:${tidpunkt(new Date(v.slut))}`,
    `SUMMARY:${text(`Visning: ${namn(h)}`)}`,
    `LOCATION:${text(plats(h))}`,
    `DESCRIPTION:${text(`Markus Lindhé, ${TELEFON}\n${adress}`)}`,
    `URL:${adress}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(vik)
    .join('\r\n')
}
