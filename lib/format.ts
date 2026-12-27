import type { HemKort, Status } from './typer.ts'

export const STATUS: Record<Status, string> = {
  salu: 'Till salu',
  snart: 'Snart till salu',
  ny: 'Nyproduktion',
  sald: 'Såld',
}

/** Sålda hem har kvar sin sida men finns inte i listorna. */
export const tillSalu = (h: Pick<HemKort, 'status'>) => h.status !== 'sald'

/** Heltal med hårda mellanslag. Egen funktion så att server och webbläsare alltid skriver likadant. */
export const heltal = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0')
export const decimal = (n: number | string) => String(n).replace('.', ',')
export const kr = (n: number) => `${heltal(n)}\u00a0kr`

export const pris = (h: Pick<HemKort, 'pris' | 'franPris' | 'status'>) =>
  !tillSalu(h) ? STATUS.sald : h.pris ? (h.franPris ? 'Från ' : '') + kr(h.pris) : 'Pris ej angivet'

const lista = (delar: (string | null | undefined | false | 0)[]) => delar.filter(Boolean).join(', ')

export const storlek = (h: Pick<HemKort, 'rum' | 'boarea' | 'tomt'>) =>
  lista([
    h.rum && `${decimal(h.rum)} rum`,
    h.boarea && `${decimal(h.boarea)} m²`,
    h.tomt && `tomt ${heltal(h.tomt)} m²`,
  ])

const KORT_TILLAGG = 16

export const namn = (h: Pick<HemKort, 'titel' | 'tillagg'>) =>
  h.tillagg && h.tillagg.length < KORT_TILLAGG ? `${h.titel}, ${h.tillagg.toLowerCase()}` : h.titel

export const storlekEllerForm = (h: HemKort) => storlek(h) || h.boendeform
export const undertext = (h: HemKort) => lista([storlekEllerForm(h), h.omrade])
export const kommalista = lista

export const MANADER = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december']

/** "2026-12-27" blir "27 december 2026". */
export const datum = (iso: string) => {
  const [ar, manad, dag] = iso.slice(0, 10).split('-').map(Number)
  return `${dag} ${MANADER[(manad ?? 1) - 1]} ${ar}`
}

/** Kortar mellan två ord så att texten med avslutande punkter ryms i `max` tecken. */
export const korta = (text: string, max: number) => {
  if (text.length <= max) return text
  const bit = text.slice(0, max)
  return `${bit.slice(0, bit.lastIndexOf(' ')).replace(/[\s,.;:–-]+$/, '')}…`
}

/** Texten som sökmotorer och delade länkar visar under hemmets namn. */
export const sokbeskrivning = (h: HemKort, rubrik: string | null) =>
  korta([`${namn(h)}, ${undertext(h)}.`, h.pris && `${pris(h)}.`, rubrik].filter(Boolean).join(' '), 160)
