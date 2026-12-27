import { TOMT, beskriv, type Filter } from './filter.ts'
import type { Profil } from './passar.ts'

/** Samma nyckel och form som prototypen, så att inget besökaren sparat går förlorat. */
export const MINNESNYCKEL = 'lindhe-v1'
export const MAX_JAMFOR = 3

type Svep = { id: string; d: 'y' | 'n'; had: boolean }

export type Minne = {
  saved: string[]
  notes: Record<string, string>
  cmp: string[]
  liked: string[]
  nope: string[]
  log: Svep[]
  prof: Profil | null
  searches: Filter[]
}

export const TOMT_MINNE: Minne = { saved: [], notes: {}, cmp: [], liked: [], nope: [], log: [], prof: null, searches: [] }

export const arObjekt = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown) => (typeof v === 'string' ? v : '')
const texter = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

export const lasProfil = (v: unknown): Profil | null =>
  arObjekt(v)
    ? { name: text(v.name), rmin: text(v.rmin), max: text(v.max), area: text(v.area), when: text(v.when), feats: texter(v.feats) }
    : null

export const lasFilter = (v: Record<string, unknown>): Filter => ({
  ...TOMT,
  ...Object.fromEntries(Object.keys(TOMT).map((k) => [k, text(v[k])])),
})

/** Läser det sparade. Allt som inte har rätt form hoppas över, så att sidan aldrig går sönder av det. */
export function las(json: string | null): Minne {
  let v: unknown
  try {
    v = JSON.parse(json ?? '')
  } catch {
    return TOMT_MINNE
  }
  if (!arObjekt(v)) return TOMT_MINNE
  return {
    saved: texter(v.saved),
    notes: arObjekt(v.notes)
      ? Object.fromEntries(Object.entries(v.notes).filter((x): x is [string, string] => typeof x[1] === 'string'))
      : {},
    cmp: texter(v.cmp).slice(0, MAX_JAMFOR),
    liked: texter(v.liked),
    nope: texter(v.nope),
    log: Array.isArray(v.log)
      ? v.log.filter(arObjekt).flatMap((x): Svep[] =>
          typeof x.id === 'string' && (x.d === 'y' || x.d === 'n') ? [{ id: x.id, d: x.d, had: x.had === true }] : [],
        )
      : [],
    prof: lasProfil(v.prof),
    searches: Array.isArray(v.searches) ? v.searches.filter(arObjekt).map(lasFilter) : [],
  }
}

export const utan = (lista: string[], id: string) => lista.filter((x) => x !== id)

export const satSparat = (m: Minne, id: string, pa: boolean): Minne =>
  pa ? { ...m, saved: [id, ...utan(m.saved, id)] } : { ...m, saved: utan(m.saved, id), cmp: utan(m.cmp, id) }

/** Ger null när tre hem redan är valda. */
export const satJamfor = (m: Minne, id: string, pa: boolean): Minne | null => {
  const cmp = utan(m.cmp, id)
  if (!pa) return { ...m, cmp }
  return cmp.length >= MAX_JAMFOR ? null : { ...m, cmp: [...cmp, id] }
}

export const svep = (m: Minne, id: string, d: 'y' | 'n'): Minne => {
  const log = [...m.log, { id, d, had: m.saved.includes(id) }]
  return d === 'y'
    ? { ...satSparat(m, id, true), liked: [...utan(m.liked, id), id], log }
    : { ...m, nope: [...utan(m.nope, id), id], log }
}

export const angra = (m: Minne): Minne => {
  const sista = m.log.at(-1)
  if (!sista) return m
  const { id, d, had } = sista
  const tillbaka = { ...m, liked: utan(m.liked, id), nope: utan(m.nope, id), log: m.log.slice(0, -1) }
  return d === 'y' && !had ? satSparat(tillbaka, id, false) : tillbaka
}

export const borjaOm = (m: Minne): Minne => ({ ...m, liked: [], nope: [], log: [] })

export const sparaSokning = (m: Minne, f: Filter): Minne => {
  const ny = { ...f, s: '' }
  return m.searches.some((x) => beskriv(x) === beskriv(ny)) ? m : { ...m, searches: [ny, ...m.searches] }
}
