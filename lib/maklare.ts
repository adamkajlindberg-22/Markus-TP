import { STATUS, decimal, heltal } from './format.ts'
import type { Hem } from './typer.ts'

/** Uppgifterna om ett hem som mäklaren kan ändra. */
export type Hemfalt = Pick<
  Hem,
  | 'titel' | 'tillagg' | 'omrade' | 'boendeform' | 'status' | 'hus' | 'rum' | 'boarea' | 'biarea' | 'tomt' | 'pris' | 'franPris'
  | 'avgift' | 'avgiftKommentar' | 'drift' | 'hyrkop' | 'visaKalkyl' | 'rubrik' | 'beskrivning' | 'hojdpunkter' | 'egenskaper'
  | 'medmaklare' | 'bildnotis'
>
/** Samma uppgifter som de står i formuläret. */
export type Formular = { [K in keyof Hemfalt]: Hemfalt[K] extends boolean ? boolean : K extends 'egenskaper' ? string[] : string }
export type Fel<K extends string> = Partial<Record<K, string>>

type Tal = { sort: 'tal'; hogst: number; decimaler?: true; enhet: string; minst?: number }
type Text = { sort: 'text'; hogst: number; kravs?: string }
type Regel = Tal | Text | { sort: 'val' } | { sort: 'ja' } | { sort: 'stycken' } | { sort: 'rader' } | { sort: 'lista' }

const REGLER = {
  titel: { sort: 'text', hogst: 120, kravs: 'Skriv adressen eller hemmets namn.' },
  tillagg: { sort: 'text', hogst: 120 },
  omrade: { sort: 'text', hogst: 80, kravs: 'Skriv området.' },
  boendeform: { sort: 'text', hogst: 80, kravs: 'Välj boendeform.' },
  status: { sort: 'val' },
  hus: { sort: 'text', hogst: 80 },
  rum: { sort: 'tal', hogst: 30, decimaler: true, enhet: 'rum' },
  boarea: { sort: 'tal', hogst: 2000, decimaler: true, enhet: 'm²' },
  biarea: { sort: 'tal', hogst: 2000, decimaler: true, enhet: 'm²' },
  tomt: { sort: 'tal', hogst: 1_000_000, enhet: 'hela kvadratmeter' },
  pris: { sort: 'tal', hogst: 500_000_000, enhet: 'hela kronor', minst: 100_000 },
  franPris: { sort: 'ja' },
  avgift: { sort: 'tal', hogst: 100_000, enhet: 'hela kronor' },
  avgiftKommentar: { sort: 'text', hogst: 300 },
  drift: { sort: 'tal', hogst: 1_000_000, enhet: 'hela kronor' },
  hyrkop: { sort: 'ja' },
  visaKalkyl: { sort: 'ja' },
  rubrik: { sort: 'text', hogst: 300 },
  beskrivning: { sort: 'stycken' },
  hojdpunkter: { sort: 'rader' },
  egenskaper: { sort: 'lista' },
  medmaklare: { sort: 'text', hogst: 120 },
  bildnotis: { sort: 'text', hogst: 300 },
} satisfies Record<keyof Hemfalt, Regel>

export const FALT = Object.keys(REGLER) as (keyof Hemfalt)[]
const MAX_TEXT = 20_000

/** "4 995 000 kr", "62,5 m²" och "3.450" går bra. Punkt före tre siffror är tusental, annars decimaltecken. */
function lasTal(text: string, r: Tal): number | { fel: string } {
  const rent = text.replace(/\s|kronor|kr|m²|m2|rum/gi, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(rent)) return { fel: 'Skriv bara siffror.' }
  const n = Number(rent)
  if (n <= 0) return { fel: 'Talet måste vara större än 0.' }
  if (!r.decimaler && !Number.isInteger(n)) return { fel: `Skriv ${r.enhet}, utan decimaler.` }
  if (r.minst && n < r.minst) return { fel: `Skriv hela priset i kronor, till exempel ${heltal(4_995_000)}.` }
  if (n > r.hogst) return { fel: `Talet får vara högst ${heltal(r.hogst)}.` }
  return Math.round(n * 10) / 10
}

/** Läser ett tal ur ett formulär med samma regler som hemmets egna fält. Null när fältet är tomt. */
export const tolkaTal = (k: 'rum' | 'boarea' | 'pris', text: string): number | null | { fel: string } => (text ? lasTal(text, REGLER[k]) : null)

export const stada = (s: string) => s.replace(/\s+/g, ' ').trim()

export const stycken = (s: string) => s.split(/\r?\n\s*\n/).map(stada).filter(Boolean)

function lasEtt(r: Regel, v: unknown): { varde: unknown } | { fel: string } {
  if (r.sort === 'ja') return typeof v === 'boolean' ? { varde: v } : { fel: 'Välj ja eller nej.' }
  if (r.sort === 'lista') {
    if (!Array.isArray(v) || v.length > 30 || v.some((x) => typeof x !== 'string' || x.length > 60)) return { fel: 'Välj i listan.' }
    return { varde: [...new Set(v.map(stada).filter(Boolean))] }
  }
  if (typeof v !== 'string') return { fel: 'Fyll i fältet igen.' }
  if (v.length > MAX_TEXT) return { fel: 'Texten är för lång.' }
  if (r.sort === 'val') return Object.hasOwn(STATUS, v) ? { varde: v } : { fel: 'Välj en status.' }
  if (r.sort === 'stycken') return { varde: stycken(v) }
  if (r.sort === 'rader') return { varde: v.split('\n').map(stada).filter(Boolean) }
  const text = stada(v)
  if (r.sort === 'text') {
    if (!text) return r.kravs ? { fel: r.kravs } : { varde: null }
    return text.length > r.hogst ? { fel: `Texten får ha högst ${r.hogst} tecken.` } : { varde: text }
  }
  if (!text) return { varde: null }
  const tal = lasTal(text, r)
  return typeof tal === 'number' ? { varde: tal } : tal
}

/** Prövar en färdig uppgift, till exempel från en hämtning, mot samma gränser som formuläret. */
export function arRimligt(k: keyof Hemfalt, v: unknown): boolean {
  const r: Regel = REGLER[k]
  if (r.sort === 'ja') return typeof v === 'boolean'
  if (r.sort === 'val') return typeof v === 'string' && Object.hasOwn(STATUS, v)
  if (r.sort === 'tal') return typeof v === 'number' && v > 0 && v >= (r.minst ?? 0) && v <= r.hogst && (r.decimaler === true || Number.isInteger(v))
  if (r.sort === 'text') return typeof v === 'string' && v.trim() !== '' && v.length <= r.hogst
  return Array.isArray(v) && v.every((x) => typeof x === 'string' && x.trim() !== '') && v.join().length <= MAX_TEXT
}

/** Läser de fält som skickats med. Samma regler används i webbläsaren och på servern. */
export function lasFalt(v: Record<string, unknown>): { falt: Partial<Hemfalt> } | { fel: Fel<keyof Hemfalt> } {
  const falt: Record<string, unknown> = {}
  const fel: Fel<keyof Hemfalt> = {}
  for (const k of FALT) {
    if (!Object.hasOwn(v, k)) continue
    const last = lasEtt(REGLER[k], v[k])
    if ('fel' in last) fel[k] = last.fel
    else falt[k] = last.varde
  }
  return Object.keys(fel).length ? { fel } : { falt }
}

/** Jämför två uppgifter som de skulle sparas, så att "4 995 000 kr" och "4995000" räknas som samma. */
export const sammaFalt = (k: keyof Hemfalt, a: unknown, b: unknown) =>
  JSON.stringify(lasEtt(REGLER[k], a)) === JSON.stringify(lasEtt(REGLER[k], b))

const siffror = (n: number | null) => (n === null ? '' : Number.isInteger(n) ? heltal(n).replace(/\u00a0/g, ' ') : decimal(n))

export const tillFormular = (h: Hemfalt): Formular => ({
  titel: h.titel,
  tillagg: h.tillagg ?? '',
  omrade: h.omrade,
  boendeform: h.boendeform,
  status: h.status,
  hus: h.hus ?? '',
  rum: siffror(h.rum),
  boarea: siffror(h.boarea),
  biarea: siffror(h.biarea),
  tomt: siffror(h.tomt),
  pris: siffror(h.pris),
  franPris: h.franPris,
  avgift: siffror(h.avgift),
  avgiftKommentar: h.avgiftKommentar ?? '',
  drift: siffror(h.drift),
  hyrkop: h.hyrkop,
  visaKalkyl: h.visaKalkyl,
  rubrik: h.rubrik ?? '',
  beskrivning: h.beskrivning.join('\n\n'),
  hojdpunkter: h.hojdpunkter.join('\n'),
  egenskaper: h.egenskaper,
  medmaklare: h.medmaklare ?? '',
  bildnotis: h.bildnotis ?? '',
})

/** Bara det som har ändrats skickas, så att två enheter inte skriver över varandras fält. */
export const andradeFalt = (fore: Formular, nu: Formular): Partial<Formular> =>
  Object.fromEntries(FALT.filter((k) => JSON.stringify(fore[k]) !== JSON.stringify(nu[k])).map((k) => [k, nu[k]]))

export function skapaSlug(titel: string, upptagna: string[]) {
  const bas =
    titel
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 80)
      .replace(/^-|-$/g, '') || 'hem'
  for (let n = 1; ; n++) {
    const slug = n === 1 ? bas : `${bas}-${n}`
    if (!upptagna.includes(slug)) return slug
  }
}

const ANNAT = 'Annat'
export const PLANRITNING = 'Planritning'
export const RUM = [
  'Vardagsrum', 'Kök', 'Matplats', 'Sovrum', 'Badrum', 'Hall', 'Balkong', 'Uteplats', 'Trädgård', 'Utsikt', 'Fasad', 'Innergård',
  'Entré', 'Tvättstuga', 'Förråd', PLANRITNING, ANNAT,
]

/** Beskrivningen läses upp för den som inte ser bilden. Rummet räcker, men en egen beskrivning är bättre. */
export const altText = (rum: string, egen: string, titel: string) =>
  stada(egen) || (rum && rum !== ANNAT ? `${rum}, ${titel}` : '')

/** Mäklarens egen beskrivning. Tomt när texten bara följer av rummet, så att den byts när rummet byts. */
export const egenText = (alt: string, titel: string) => (RUM.some((r) => altText(r, '', titel) === alt) ? '' : alt)

export type Visningsfalt = 'dag' | 'fran' | 'till' | 'platser'
export type NyVisning = { dag: string; fran: string; till: string; platser: number | null }

const arDag = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s)
const arKlocka = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s)

export function lasVisning(v: Record<string, unknown>, idag: string): { visning: NyVisning } | { fel: Fel<Visningsfalt> } {
  const text = (k: Visningsfalt) => (typeof v[k] === 'string' ? v[k].trim() : '')
  const [dag, fran, till, platser] = [text('dag'), text('fran'), text('till'), text('platser')]
  const fel: Fel<Visningsfalt> = {}
  if (!arDag(dag)) fel.dag = 'Välj en dag.'
  else if (dag < idag) fel.dag = 'Dagen har redan varit.'
  if (!arKlocka(fran)) fel.fran = 'Välj när visningen börjar.'
  if (!arKlocka(till)) fel.till = 'Välj när visningen slutar.'
  else if (arKlocka(fran) && till <= fran) fel.till = 'Visningen måste sluta efter att den har börjat.'
  if (platser && !/^[1-9]\d{0,2}$/.test(platser)) fel.platser = 'Skriv ett antal mellan 1 och 999, eller lämna tomt.'
  return Object.keys(fel).length ? { fel } : { visning: { dag, fran, till, platser: platser ? Number(platser) : null } }
}

export const BOENDEFORMER = [
  'Bostadsrätt', 'Ägarlägenhet', 'Villa', 'Radhus', 'Kedjehus', 'Parhus', 'Fritidshus', 'Kolonilott', 'Tomt', 'Nybyggnadsprojekt',
]
