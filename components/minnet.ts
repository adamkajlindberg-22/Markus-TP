'use client'
import { andringar, koa, lasAndringar, medKonto, tillampa, type Andring, type Kontominne } from '@/lib/konto.ts'
import type { Bevakningar, Bevakningsval } from '@/lib/bevakning-sql.ts'
import { MINNESNYCKEL, TOMT_MINNE, arObjekt, las, lasFilter, type Minne } from '@/lib/minne.ts'
import { kartminne } from './kartminne'
import { lagring } from './lagring'
import { maklarutkast } from './maklarutkast'
import { paborjade } from './paborjat'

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
  maklare: boolean
  /** Det som ger mejl om nya hem. Finns bara på kontot. */
  bevakar: Bevakningar
}

const INGET_BEVAKAS: Bevakningar = { smak: false, sokningar: [] }
const lasBevakar = (v: unknown): Bevakningar =>
  arObjekt(v) ? { smak: v.smak === true, sokningar: Array.isArray(v.sokningar) ? v.sokningar.filter(arObjekt).map(lasFilter) : [] } : INGET_BEVAKAS

function lasKonto(json: string | null): Konto | null {
  const v: unknown = json && JSON.parse(json)
  if (!arObjekt(v) || typeof v.id !== 'string') return null
  return {
    id: v.id,
    epost: String(v.epost ?? ''),
    ko: lasAndringar(v.ko) ?? [],
    utgangen: v.utgangen === true,
    maklare: v.maklare === true,
    bevakar: lasBevakar(v.bevakar),
  }
}

/** Ändringar som inte hann skickas innan någon annan loggade in, per konto. */
type Vantande = Record<string, Andring[]>

function lasVantande(json: string | null): Vantande | null {
  const v: unknown = json && JSON.parse(json)
  return arObjekt(v) ? Object.fromEntries(Object.entries(v).map(([id, ko]) => [id, lasAndringar(ko) ?? []])) : null
}

const minne = lagring<Minne>(MINNESNYCKEL, las, TOMT_MINNE)
const konto = lagring<Konto | null>('lindhe-konto', lasKonto, null)
const vantande = lagring<Vantande | null>('lindhe-vantar', lasVantande, null)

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
  paborjade.clear()
  maklarutkast.satt(null)
}

function lagUndan(id: string, ko: Andring[]) {
  const { [id]: _, ...andras } = vantande.hamta() ?? {}
  const alla = ko.length ? { ...andras, [id]: ko } : andras
  vantande.satt(Object.keys(alla).length ? alla : null)
}

/** Markerar att inloggningen har gått ut. Det sparade och kön ligger kvar. */
export function gattUt() {
  const k = konto.hamta()
  if (k && !k.utgangen) konto.satt({ ...k, utgangen: true })
}

export type Synksvar = 'klart' | 'utloggad' | 'fel'
type Kontosvar = { id: string; epost: string; maklare: boolean; bevakar: Bevakningar; minne: Kontominne; behollKontots: boolean }

const inloggadSom = () => /(?:^|; )konto=([0-9a-f-]{36})/.exec(document.cookie)?.[1] ?? null
const samma = (a: Andring) => (b: Andring) => JSON.stringify(a) === JSON.stringify(b)

function brytEfter(ms: number) {
  const c = new AbortController()
  setTimeout(() => c.abort(), ms)
  return c.signal
}

const skicka = (adress: string, data: object, keepalive = false) =>
  fetch(adress, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    keepalive,
    signal: brytEfter(20_000),
  })

/**
 * En flik i taget pratar med kontot. Annars kan ett sent svar i en flik skriva tillbaka det som en
 * annan just har loggat ut från. Svarar inte den andra fliken i tid fortsätter den här ändå.
 */
export async function ensam<T>(gor: () => Promise<T>): Promise<T> {
  if (!navigator.locks) return gor()
  let fickTuren = false
  try {
    return await navigator.locks.request('lindhe-konto', { signal: brytEfter(8000) }, () => {
      fickTuren = true
      return gor()
    })
  } catch (fel) {
    if (fickTuren) throw fel
    return gor()
  }
}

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
  // Den som lämnar sidan hinner inte vänta på sin tur.
  pagar ??= (lamnar ? synkaNu(true) : ensam(() => synkaNu(false))).finally(() => {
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
    gattUt()
    return 'utloggad'
  }
  if (k && k.id !== id) {
    // Det som ligger här hör till ett annat konto och finns kvar där. Det som inte är skickat får vänta på sin ägare.
    lagUndan(k.id, k.ko)
    glom()
    k = { id, epost: '', ko: [], utgangen: false, maklare: false, bevakar: INGET_BEVAKAS }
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
  // Har någon loggat ut eller bytt konto i en annan flik hör svaret inte hemma här längre.
  const bytt = () => {
    const nu = konto.hamta()
    return nu ? nu.id !== id : !flytta
  }
  if (bytt()) return 'utloggad'
  if (svar.status === 410) {
    lagUndan(id, [])
    glom()
    return 'utloggad'
  }
  if (svar.status === 401) {
    gattUt()
    return 'utloggad'
  }
  if (svar.status === 409) planera(1000) // Kakan pekade på fel konto. Servern har rättat den nu.
  if (!svar.ok) return 'fel'

  let s: Kontosvar
  try {
    s = await svar.json()
  } catch {
    return 'fel'
  }
  if (bytt() || inloggadSom() !== id) return 'utloggad'
  // Det som hann ändras medan svaret var på väg gäller före det som hämtades.
  const nyss = flytta
    ? andringar(flytta, minne.hamta())
    : (konto.hamta()?.ko ?? []).filter((a) => !skickat.some(samma(a)))
  const kvar = koa(vantande.hamta()?.[id] ?? [], nyss)
  konto.satt({ id: s.id, epost: s.epost, ko: kvar, utgangen: false, maklare: s.maklare, bevakar: lasBevakar(s.bevakar) })
  if (vantande.hamta()?.[id]) lagUndan(id, [])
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

/** Slår på eller av mejl om nya hem. Väntar in kön, så att en sökning som nyss sparades finns på kontot. */
export async function bevaka(val: Bevakningsval): Promise<Synksvar> {
  await pagar
  return ensam(async () => {
    const k = konto.hamta()
    if (!k || k.utgangen) return 'utloggad'
    try {
      const svar = await skicka('/api/bevakning', { id: k.id, ...val })
      if (svar.status === 401 || svar.status === 409 || svar.status === 410) {
        gattUt()
        return 'utloggad'
      }
      if (!svar.ok) return 'fel'
      const bevakar = lasBevakar(await svar.json())
      const nu = konto.hamta()
      if (nu?.id === k.id) konto.satt({ ...nu, bevakar })
      return 'klart'
    } catch {
      return 'fel'
    }
  })
}

/** Loggar ut och tömmer webbläsaren, men bara när allt säkert finns på kontot. */
export async function loggaUt(): Promise<boolean> {
  await pagar
  clearTimeout(klocka)
  return ensam(async () => {
    if ((await synkaNu(false)) === 'fel' || konto.hamta()?.ko.length) return false
    try {
      if (!(await fetch('/api/inloggning', { method: 'DELETE', signal: brytEfter(20_000) })).ok) return false
    } catch {
      return false
    }
    glom()
    return true
  })
}

/** Tömmer webbläsaren. Med `kontot` raderas först kontot, och går inte det ligger allt kvar. */
export async function raderaAllt(kontot: boolean): Promise<Synksvar> {
  await pagar
  clearTimeout(klocka)
  return ensam(async () => {
    if (kontot) {
      if (konto.hamta()?.utgangen !== false) return 'utloggad'
      try {
        const { ok, status } = await skicka('/api/konto/radera', {})
        if (status === 401) {
          gattUt()
          return 'utloggad'
        }
        if (!ok && status !== 410) return 'fel'
      } catch {
        return 'fel'
      }
    }
    glom()
    vantande.satt(null)
    kartminne.satt(null)
    return 'klart'
  })
}
