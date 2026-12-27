import { STATUS } from './format.ts'
import type { HemKort } from './typer.ts'

/**
 * Nycklarna är korta eftersom prototypen redan sparar sökningar i webbläsaren med dem:
 * st status, q sökord, a område, r rum, m minsta yta, p högsta pris, s sortering.
 */
export type Filter = { st: string; q: string; a: string; r: string; m: string; p: string; s: string }

export const TOMT: Filter = { st: '', q: '', a: '', r: '', m: '', p: '', s: '' }

export const SORTERING = {
  pl: { text: 'Lägsta pris', url: 'lagsta-pris' },
  ph: { text: 'Högsta pris', url: 'hogsta-pris' },
  mh: { text: 'Största yta', url: 'storsta-yta' },
  ml: { text: 'Minsta yta', url: 'minsta-yta' },
  t: { text: 'Adress A till Ö', url: 'adress' },
} as const

const URLNAMN = { st: 'status', q: 'sok', a: 'omrade', r: 'rum', m: 'yta', p: 'pris', s: 'sortera' } as const
const NYCKLAR = Object.keys(URLNAMN) as (keyof Filter)[]
const HELTAL = /^[1-9]\d{0,8}$/

/** Statusar att filtrera på. Sålda hem finns inte i listan. */
export const STATUSVAL = Object.entries(STATUS).filter(([k]) => k !== 'sald')

const uppfyller = (h: HemKort, f: Filter) =>
  (!f.st || h.status === f.st) &&
  (!f.a || h.omrade === f.a) &&
  (!f.r || (f.r === '4' ? (h.rum ?? 0) >= 4 : h.rum === Number(f.r))) &&
  (!f.m || (h.boarea ?? 0) >= Number(f.m)) &&
  (!f.p || (h.pris !== null && h.pris <= Number(f.p))) &&
  (!f.q.trim() ||
    [h.titel, h.tillagg, h.omrade, h.boendeform].join(' ').toLowerCase().includes(f.q.trim().toLowerCase()))

/** Tal i vald riktning. Hem som saknar uppgiften hamnar alltid sist. */
const efter = (nyckel: 'pris' | 'boarea', riktning: 1 | -1) => (a: HemKort, b: HemKort) => {
  const x = a[nyckel]
  const y = b[nyckel]
  if (x === null || y === null) return Number(x === null) - Number(y === null)
  return riktning * (x - y)
}

const JAMFORELSE: Record<string, (a: HemKort, b: HemKort) => number> = {
  pl: efter('pris', 1),
  ph: efter('pris', -1),
  mh: efter('boarea', -1),
  ml: efter('boarea', 1),
  t: (a, b) => a.titel.localeCompare(b.titel, 'sv'),
}

export const filtrera = (hem: HemKort[], f: Filter) => {
  const traffar = hem.filter((h) => uppfyller(h, f)).sort((a, b) => a.ordning - b.ordning)
  const jamfor = JAMFORELSE[f.s]
  return jamfor ? traffar.sort(jamfor) : traffar
}

export const gomdaUtanPris = (hem: HemKort[], f: Filter) =>
  f.p !== '' && hem.some((h) => h.pris === null && uppfyller(h, { ...f, p: '' }))

export const aktivt = (f: Filter) => NYCKLAR.some((k) => k !== 's' && f[k] !== '')

export const beskriv = (f: Filter) =>
  [
    f.st && STATUS[f.st as keyof typeof STATUS],
    f.q && `”${f.q}”`,
    f.a,
    f.r && (f.r === '4' ? 'minst 4 rum' : `${f.r} rum`),
    f.m && `minst ${f.m} m²`,
    f.p && `högst ${String(Number(f.p) / 1e6).replace('.', ',')} miljoner`,
  ]
    .filter(Boolean)
    .join(', ')

export const tillUrl = (f: Filter) => {
  const u = new URLSearchParams()
  for (const k of NYCKLAR) {
    if (f[k]) u.set(URLNAMN[k], k === 's' ? SORTERING[f.s as keyof typeof SORTERING].url : f[k])
  }
  return u.toString()
}

export const franUrl = (u: { get(namn: string): string | null }): Filter => {
  const v = (k: keyof Filter) => u.get(URLNAMN[k]) ?? ''
  const tal = (k: keyof Filter) => (HELTAL.test(v(k)) ? v(k) : '')
  const sortering = Object.entries(SORTERING).find(([, x]) => x.url === v('s'))
  return {
    st: STATUSVAL.some(([k]) => k === v('st')) ? v('st') : '',
    q: v('q').slice(0, 80),
    a: v('a').slice(0, 80),
    r: tal('r'),
    m: tal('m'),
    p: tal('p'),
    s: sortering ? sortering[0] : '',
  }
}

export const omraden = (hem: HemKort[]) =>
  [...new Set(hem.map((h) => h.omrade))].sort((a, b) => a.localeCompare(b, 'sv'))
