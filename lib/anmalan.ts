import { arObjekt } from './minne.ts'
import { tidskort } from './tid.ts'

export const TYPER = {
  intresse: 'Intresseanmälan',
  visning: 'Visningsförfrågan',
  vardering: 'Värdering',
  onskemal: 'Önskemål',
  fraga: 'Meddelande',
} as const

export type Anmalningstyp = keyof typeof TYPER
export type Falt = 'visning' | 'namn' | 'epost' | 'telefon' | 'meddelande' | 'samtycke'
export type Falttext = Partial<Record<Falt, string>>

export type Anmalan = {
  /** Skapas i webbläsaren, så att samma anmälan aldrig sparas två gånger om den skickas igen. */
  id: string
  typ: Anmalningstyp
  /** Hemmets adress på sidan. */
  hem: string | null
  namn: string
  epost: string | null
  telefon: string | null
  meddelande: string
  /** Visningstiden som besökaren valde. */
  visning: string | null
  /** Id på tidigare försök som den här anmälan rättar. */
  rattar: string[]
}

export const MAX_MEDDELANDE = 8000
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const EPOST = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>".]+$/

export const arEpost = (s: string) => s.length <= 254 && EPOST.test(s)
const arTelefon = (s: string) => /^[+\d\s()/-]{7,40}$/.test(s) && s.replace(/\D/g, '').length >= 7

/** Kontrollerar formuläret. Samma regler används i webbläsaren och på servern. */
export function lasAnmalan(v: unknown): { anmalan: Anmalan } | { fel: Falttext } {
  if (!arObjekt(v)) return { fel: {} }
  const text = (k: string) => (typeof v[k] === 'string' ? v[k].trim() : '')
  const hem = v.hem ?? null
  const visning = text('visning') || null
  if (visning && !UUID.test(visning)) return { fel: {} }
  if (!UUID.test(text('id')) || !Object.hasOwn(TYPER, text('typ')) || (hem !== null && typeof hem !== 'string')) return { fel: {} }

  const [namn, epost, telefon, meddelande] = [text('namn'), text('epost'), text('telefon'), text('meddelande')]
  const fel: Falttext = {}
  if (!namn) fel.namn = 'Skriv ditt namn.'
  else if (namn.length > 120) fel.namn = 'Namnet får ha högst 120 tecken.'
  if (!epost && !telefon) fel.epost = 'Skriv en mejladress eller ett telefonnummer, så att Markus kan svara.'
  else if (epost && !arEpost(epost)) fel.epost = 'Mejladressen ser inte rätt ut. Den ska se ut som namn@exempel.se.'
  if (telefon && !arTelefon(telefon)) fel.telefon = 'Skriv telefonnumret med minst sju siffror.'
  if (!meddelande) fel.meddelande = 'Skriv ett meddelande.'
  else if (meddelande.length > MAX_MEDDELANDE) fel.meddelande = `Meddelandet får ha högst ${MAX_MEDDELANDE} tecken.`
  if (v.samtycke !== true) fel.samtycke = 'Kryssa i rutan så att Markus får ta emot uppgifterna.'
  if (Object.keys(fel).length) return { fel }

  return {
    anmalan: {
      id: text('id').toLowerCase(),
      typ: text('typ') as Anmalningstyp,
      hem,
      namn,
      epost: epost || null,
      telefon: telefon || null,
      meddelande,
      visning,
      rattar: Array.isArray(v.rattar) ? v.rattar.filter((x): x is string => typeof x === 'string' && UUID.test(x)).slice(-20) : [],
    },
  }
}

export type SparadAnmalan = Omit<Anmalan, 'hem' | 'visning' | 'rattar'> & {
  hem: string | null
  slug: string | null
  visning: Date | null
  skapad: Date
}

const DAG = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'long', timeZone: 'Europe/Stockholm' })
const TID = new Intl.DateTimeFormat('sv-SE', { timeStyle: 'short', timeZone: 'Europe/Stockholm' })

/** Mejlet till Markus. Det går att svara på direkt när besökaren har lämnat en mejladress. */
export function brev(a: SparadAnmalan, sajt: string): { amne: string; text: string; svara?: string } {
  const rader = [
    `Namn: ${a.namn}`,
    a.epost && `Mejl: ${a.epost}`,
    a.telefon && `Telefon: ${a.telefon}`,
    a.hem && `Hem: ${a.hem}`,
    a.visning && `Vald visning: ${tidskort(a.visning.toISOString())}`,
    a.slug && `${sajt}/hem/${a.slug}`,
  ].filter(Boolean)
  return {
    amne: `${TYPER[a.typ]}${a.hem ? `: ${a.hem}` : ''}, från ${a.namn}`.replace(/\s+/g, ' '),
    text: [
      `${TYPER[a.typ]} från din sida`,
      rader.join('\n'),
      a.meddelande,
      `Skickat ${DAG.format(a.skapad)} kl. ${TID.format(a.skapad).replace(':', '.')}.`,
      a.epost && 'Svara på det här mejlet, så går svaret till avsändaren.',
    ]
      .filter(Boolean)
      .join('\n\n'),
    svara: a.epost ?? undefined,
  }
}
