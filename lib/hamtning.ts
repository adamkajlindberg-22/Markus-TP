import { FALT, arRimligt, type Hemfalt } from './maklare.ts'
import type { Bild } from './typer.ts'

/** Det som går att läsa om ett hem på Mäklarringens sida. Ett fält som inte stod där utelämnas. */
export type Kallfalt = Partial<{ [K in Kallnyckel]: NonNullable<Hemfalt[K]> }>
type Kallnyckel =
  | 'titel' | 'omrade' | 'boendeform' | 'status' | 'rum' | 'boarea' | 'biarea' | 'tomt' | 'pris' | 'franPris' | 'avgift' | 'drift'
  | 'hyrkop' | 'rubrik' | 'beskrivning' | 'hojdpunkter' | 'bildnotis'
export type Kallbild = { id: string; url: string; typ: Bild['typ'] }
/** Svensk tid, skriven som 2027-01-10T12:00. */
export type Kallvisning = { id: string; start: string; slut: string }
export type Kallhem = { kallId: string; lank: string; falt: Kallfalt; bilder: Kallbild[]; visningar: Kallvisning[] }
/** Det som sparas om varje hem, så att nästa hämtning ser vad som är nytt. Bilder och visningar sparas som id. */
export type Senast = { falt: Kallfalt; bilder: string[]; visningar?: string[] }

/** Ett fel som mäklaren kan förstå. Texten visas i /admin och i mejlet. */
export class Hamtfel extends Error {}

/** Texterna på sidan är genomgångna. Den första hämtningen skriver inte över dem, bara senare ändringar hos källan. */
const TEXTER: (keyof Kallfalt)[] = ['titel', 'omrade', 'boendeform', 'rubrik', 'beskrivning', 'hojdpunkter', 'bildnotis']
/** Fler än så här många hem brukar inte försvinna på en gång. Då är det troligare att sidan inte lästes rätt. */
const rimligtBorta = (antal: number) => Math.max(3, Math.floor(antal / 3))

const klocka = (s: string) => (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s) && new Date(`${s}Z`).getTime()) || Number.NaN
const rimligVisning = ({ start, slut }: Kallvisning) => {
  const langd = klocka(slut) - klocka(start)
  return langd > 0 && langd <= 24 * 60 * 60 * 1000 && new Date(klocka(start)).toISOString().startsWith(start)
}

/** Prövar hela hämtningen innan något ändras. Svarar med vad som är fel, eller null om allt ser rätt ut. */
export function granska(hem: Kallhem[], kanda: string[]): string | null {
  if (!hem.length) return 'Sidan visade inga hem.'
  const ids = new Set(hem.map((h) => h.kallId))
  if (ids.size !== hem.length) return 'Samma hem fanns två gånger på sidan.'
  const kvar = kanda.filter((id) => ids.has(id)).length
  if (kanda.length - kvar > rimligtBorta(kanda.length)) {
    return `Sidan visade bara ${kvar} av ${kanda.length} hem. Stämmer det kan du själv markera de andra som sålda och hämta igen.`
  }
  for (const h of hem) {
    const namn = h.falt.titel || h.kallId
    if (!h.falt.titel) return `Hemmet ${h.kallId} saknade namn.`
    if (!/^[\w-]+$/.test(h.kallId) || !h.lank.startsWith('https://www.maklarringen.se/')) return `Hemmet ${namn} hade en länk som inte går till Mäklarringen.`
    for (const k of Object.keys(h.falt) as (keyof Kallfalt)[]) {
      if (!FALT.includes(k) || !arRimligt(k, h.falt[k])) return `Hemmet ${namn} hade en uppgift som inte stämmer: ${k}.`
    }
    if (!h.visningar.every(rimligVisning)) return `Hemmet ${namn} hade en visning med en tid som inte stämmer.`
  }
  return null
}

const samma = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Vad som har ändrats hos källan sedan förra hämtningen. Mäklarens egna ändringar gäller före källan, och
 * en uppgift som har försvunnit från källan ligger kvar på sidan.
 */
export function skillnad(h: Kallhem, senast: Senast | null, egna: string[], { saknarBilder = false } = {}): { falt: Kallfalt; bilder: Kallbild[] } {
  const nytt = ([k, v]: [string, unknown]) => {
    const nyckel = k as keyof Kallfalt
    if (egna.includes(nyckel)) return false
    return senast ? !samma(senast.falt[nyckel], v) : !TEXTER.includes(nyckel)
  }
  return {
    falt: Object.fromEntries(Object.entries(h.falt).filter(nytt)),
    bilder: h.bilder.filter((b) => (senast ? !senast.bilder.includes(b.id) : saknarBilder)),
  }
}
