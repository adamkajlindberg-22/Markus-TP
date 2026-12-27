import { decimal, kommalista } from './format.ts'
import { stada, tolkaTal, type Fel } from './maklare.ts'

/** Ett hem som ännu inte annonseras, så som besökaren får se det. Adressen finns inte ens i databasen. */
export type Dolt = { id: string; omrade: string; boendeform: string; rum: number | null; boarea: number | null; prisFran: number | null }

/** Det som mäklaren fyller i. */
export type NyttDolt = Omit<Dolt, 'id'> & { egetNamn: string; godkant: boolean; synlig: boolean }
export type DoltFalt = 'egetNamn' | 'omrade' | 'boendeform' | 'rum' | 'boarea' | 'pris' | 'godkant'

const STEG = 500_000

/** Läser formuläret. Priset avrundas nedåt till en halv miljon här, så att det exakta aldrig sparas. */
export function lasDolt(v: Record<string, unknown>): { dolt: NyttDolt } | { fel: Fel<DoltFalt> } {
  const text = (k: string) => (typeof v[k] === 'string' ? stada(v[k]) : '')
  const [egetNamn, omrade, boendeform] = [text('egetNamn'), text('omrade'), text('boendeform')]
  const [godkant, synlig] = [v.godkant === true, v.synlig === true]
  const fel: Fel<DoltFalt> = {}
  const tal = (k: 'rum' | 'boarea' | 'pris') => {
    const svar = tolkaTal(k, text(k))
    if (typeof svar === 'object' && svar !== null) fel[k] = svar.fel
    return typeof svar === 'number' ? svar : null
  }
  if (egetNamn.length > 120) fel.egetNamn = 'Texten får ha högst 120 tecken.'
  if (!omrade) fel.omrade = 'Skriv området.'
  else if (/\d/.test(omrade)) fel.omrade = 'Skriv bara området, inte adressen. Det här syns för besökare.'
  else if (omrade.length > 80) fel.omrade = 'Texten får ha högst 80 tecken.'
  if (!boendeform || boendeform.length > 80) fel.boendeform = 'Välj boendeform.'
  const [rum, boarea, pris] = [tal('rum'), tal('boarea'), tal('pris')]
  if (synlig && !godkant) fel.godkant = 'Kryssa i att säljaren har godkänt, annars kan hemmet inte visas.'
  if (Object.keys(fel).length) return { fel }
  return { dolt: { egetNamn, omrade, boendeform, rum, boarea, prisFran: pris === null ? null : Math.floor(pris / STEG) * STEG, godkant, synlig } }
}

const miljoner = (n: number) => decimal(n / 1_000_000)

/** "7,5 till 8 miljoner kr" */
export const prisniva = (fran: number | null) =>
  fran === null ? 'pris ej angivet' : fran === 0 ? 'under 500 000 kr' : `${miljoner(fran)} till ${miljoner(fran + STEG)} miljoner kr`

export const beskrivDolt = (h: Dolt) =>
  kommalista([`${h.boendeform} i ${h.omrade}`, h.rum && `${decimal(h.rum)} rum`, h.boarea && `${decimal(h.boarea)} m²`, prisniva(h.prisFran)])

export const rubrikForDolda = (antal: number) =>
  antal === 0 ? 'Berätta vad du söker' : antal === 1 ? 'Ett hem som inte annonseras' : `${antal} hem som inte annonseras`
