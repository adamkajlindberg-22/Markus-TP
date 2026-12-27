import { decimal } from './format.ts'
import type { HemKort } from './typer.ts'

/** Egenskaper som besökaren kan önska och som smaken bygger på. */
export const EGENSKAPER = ['Balkong', 'Uteplats', 'Högt upp', 'Garage', 'Ägarlägenhet', 'Nära vatten', 'Egen tomt']

export const MINST_GILLADE = 3

export type Drag = { namn: string; varfor: string; vikt: number }
export type Smak = { drag: Drag[]; mellanstorlek: number | null; antal: number }

const antalMed = (hem: HemKort[], test: (h: HemKort) => boolean) => hem.filter(test).length

/** Vanligaste värdet. Vid lika vinner det som sorteras först. */
const vanligast = <T extends string | number>(varden: T[]) => {
  const unika = [...new Set(varden)].sort((a, b) =>
    typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'sv'),
  )
  return unika
    .map((varde) => ({ varde, antal: varden.filter((x) => x === varde).length }))
    .sort((a, b) => b.antal - a.antal)[0]
}

/**
 * Ett drag räknas när minst två gillade hem har det och de är minst hälften av de gillade
 * (område: minst 60 procent). Avvisade hem med samma egenskap sänker dess plats.
 */
export function smak(gillade: HemKort[], nej: HemKort[]): Smak | null {
  const n = gillade.length
  if (!n) return null
  const varfor = (antal: number) => `${antal} av ${n} hem du gillade`
  const drag: Drag[] = []

  for (const namn of EGENSKAPER) {
    const har = (h: HemKort) => h.egenskaper.includes(namn)
    const antal = antalMed(gillade, har)
    if (antal >= 2 && antal / n >= 0.5) {
      drag.push({ namn, varfor: varfor(antal), vikt: antal / n - (antalMed(nej, har) / (nej.length || 1)) * 0.5 })
    }
  }

  const rum = vanligast(gillade.flatMap((h) => h.rum ?? []))
  if (rum && rum.antal >= 2 && rum.antal / n >= 0.5) {
    drag.push({ namn: `${decimal(rum.varde)} rum`, varfor: varfor(rum.antal), vikt: 1 })
  }

  const omrade = vanligast(gillade.map((h) => h.omrade))
  if (omrade && omrade.antal >= 2 && omrade.antal / n >= 0.6) {
    drag.push({ namn: omrade.varde, varfor: varfor(omrade.antal), vikt: 1 })
  }

  const ytor = gillade.flatMap((h) => h.boarea ?? []).sort((a, b) => a - b)
  return {
    drag: drag.sort((a, b) => b.vikt - a.vikt),
    mellanstorlek: ytor[ytor.length >> 1] ?? null,
    antal: n,
  }
}

const LAGOM = 12

/** Gillade hem med det som liknar smaken mest först, och vad som passar. */
export function rangordna(gillade: HemKort[], s: Smak | null) {
  if (!s) return []
  const namn = new Set(s.drag.map((d) => d.namn))
  const rum = (h: HemKort) => (h.rum === null ? '' : `${decimal(h.rum)} rum`)
  return gillade
    .map((hem) => ({
      hem,
      varfor: [
        ...hem.egenskaper.filter((k) => namn.has(k)).map((k) => k.toLowerCase()),
        namn.has(rum(hem)) && rum(hem),
        namn.has(hem.omrade) && hem.omrade,
        s.mellanstorlek !== null &&
          hem.boarea !== null &&
          Math.abs(hem.boarea - s.mellanstorlek) <= LAGOM &&
          'lagom stort för dig',
      ].filter((x): x is string => Boolean(x)),
    }))
    .sort((a, b) => b.varfor.length - a.varfor.length)
}
