'use client'
import { andringar, koa, lasAndringar, medKonto, tillampa, type Andring, type Kontominne } from '@/lib/konto.ts'
import { MINNESNYCKEL, TOMT_MINNE, arObjekt, las, type Minne } from '@/lib/minne.ts'
import { lagring } from './lagring'

export { useKlar } from './lagring'

/**
 * Sidan läser alltid det sparade från webbläsaren, så den är snabb och fungerar utan konto och
 * uppkoppling. För den som är inloggad läggs varje ändring dessutom i en kö som skickas till kontot.
 */
type Konto = {
  id: string
  epost: string
  /** Ändringar som inte har kommit fram till kontot än. */
  ko: Andring[]
  /** Inloggningen har gått ut. Kön ligger kvar till nästa gång samma person loggar in. */
  utgangen: boolean
}

function lasKonto(json: string | null): Konto | null {
  const v: unknown = json && JSON.parse(json)
  if (!arObjekt(v) || typeof v.id !== 'string') return null
  return { id: v.id, epost: String(v.epost ?? ''), ko: lasAndringar(v.ko) ?? [], utgangen: v.utgangen === true }
}

const minne = lagring<Minne>(MINNESNYCKEL, las, TOMT_MINNE)
const konto = lagring<Konto | null>('lindhe-konto', lasKonto, null)

export const useMinne = minne.use
export const useKonto = konto.use

/** Ändrar det besökaren sparat. */
export function andra(gor: (m: Minne) => Minne) {
  const fore = minne.hamta()
  const efter = gor(fore)
  minne.satt(efter)
  const k = konto.hamta()
  const nya = k ? andringar(fore, efter) : []
  if (!k || !nya.length) return
  konto.satt({ ...k, ko: koa(k.ko, nya) })
  planera(800)
}

const glom = () => {
  konto.satt(null)
  minne.satt(TOMT_MINNE)
}

export type Synksvar = 'klart' | 'utloggad' | 'fel'
type Kontosvar = { id: string; epost: string; minne: Kontominne; behollKontots: boolean }

const inloggadSom = () => /(?:^|; )konto=([0-9a-f-]{36})/.exec(document.cookie)?.[1] ?? null
const samma = (a: Andring) => (b: Andring) => JSON.stringify(a) === JSON.stringify(b)

const skicka = (adress: string, data: object, keepalive = false) =>
  fetch(adress, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), keepalive })

let klocka: ReturnType<typeof setTimeout> | undefined
let senast = 0
let pagar: Promise<Synksvar> | null = null
/** Sant om önskemålen skilde sig åt vid flytten, så att sidan kan berätta att kontots gäller. */
let behollKontots = false

function planera(om: number) {
  clearTimeout(klocka)
  klocka = setTimeout(() => void synka(), om)
}

/** Skickar kön och hämtar det som ändrats på andra enheter. Ett anrop i taget. */
export function synka(lamnar = false): Promise<Synksvar> {
  clearTimeout(klocka)
  pagar ??= synkaNu(lamnar).finally(() => {
    pagar = null
    const k = konto.hamta()
    if (k?.ko.length && !k.utgangen) planera(document.visibilityState === 'visible' && navigator.onLine ? 5000 : 60_000)
  })
  return pagar
}

async function synkaNu(lamnar: boolean): Promise<Synksvar> {
  const id = inloggadSom()
  let k = konto.hamta()
  if (!id) {
    if (k && !k.utgangen) konto.satt({ ...k, utgangen: true })
    return 'utloggad'
  }
  if (k && k.id !== id) {
    // Det som ligger här hör till ett annat konto och finns kvar där.
    glom()
    k = { id, epost: '', ko: [], utgangen: false }
    konto.satt(k)
  }
  const flytta = k ? null : minne.hamta()
  const skickat = k?.ko ?? []

  let svar: Response
  try {
    svar = await skicka('/api/konto', flytta ? { id, flytta } : { id, andringar: skickat }, lamnar)
  } catch {
    return 'fel'
  }
  if (svar.status === 410) {
    glom()
    return 'utloggad'
  }
  if (svar.status === 401) {
    const nu = konto.hamta()
    if (nu) konto.satt({ ...nu, utgangen: true })
    return 'utloggad'
  }
  if (!svar.ok) return 'fel'

  const s: Kontosvar = await svar.json()
  // Det som hann ändras medan svaret var på väg gäller före det som hämtades.
  const kvar = flytta
    ? andringar(flytta, minne.hamta())
    : (konto.hamta()?.ko ?? []).filter((a) => !skickat.some(samma(a)))
  konto.satt({ id: s.id, epost: s.epost, ko: kvar, utgangen: false })
  minne.satt(medKonto(minne.hamta(), tillampa({ ...minne.hamta(), ...s.minne }, kvar)))
  behollKontots = s.behollKontots
  senast = Date.now()
  return 'klart'
}

/** Körs när sidan öppnas. Den som aldrig har loggat in påverkas inte och inget skickas. */
export function borjaSynka() {
  const berors = () => Boolean(inloggadSom() || konto.hamta())
  const synlighet = () => {
    if (!berors()) return
    if (document.visibilityState === 'hidden') {
      const k = konto.hamta()
      // Webbläsaren skickar klart högst 64 kB efter att sidan har stängts.
      if (k?.ko.length) void synka(JSON.stringify(k.ko).length < 60_000)
    } else if (Date.now() - senast > 20_000) void synka()
  }
  const uppkopplad = () => berors() && void synka()
  if (berors()) void synka()
  document.addEventListener('visibilitychange', synlighet)
  addEventListener('online', uppkopplad)
  return () => {
    document.removeEventListener('visibilitychange', synlighet)
    removeEventListener('online', uppkopplad)
  }
}

/** Körs direkt efter en inloggning. Svarar med vad besökaren behöver veta. */
export async function valkommen(): Promise<{ ok: boolean; behollKontots: boolean }> {
  await pagar
  const ok = (await synka()) === 'klart'
  return { ok, behollKontots: ok && behollKontots }
}

/** Loggar ut och tömmer webbläsaren, men bara när allt säkert finns på kontot. */
export async function loggaUt(): Promise<boolean> {
  await pagar
  if ((await synka()) === 'fel' || konto.hamta()?.ko.length) return false
  try {
    if (!(await fetch('/api/inloggning', { method: 'DELETE' })).ok) return false
  } catch {
    return false
  }
  glom()
  return true
}

/** Raderar kontot om någon är inloggad, och alltid det som ligger i webbläsaren. */
export async function raderaAllt(): Promise<boolean> {
  const k = konto.hamta()
  if (k && !k.utgangen) {
    await pagar
    try {
      const { ok, status } = await skicka('/api/konto/radera', {})
      if (!ok && status !== 410) return false
    } catch {
      return false
    }
  }
  glom()
  return true
}
