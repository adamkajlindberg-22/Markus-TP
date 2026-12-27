import { beskriv, type Filter } from './filter.ts'
import { arObjekt, las, lasFilter, lasProfil, satSparat, sparaSokning, utan, type Minne } from './minne.ts'
import type { Profil } from './passar.ts'

/** Det som följer med kontot. Jämförelsen och loggen för ångra stannar i webbläsaren. */
export type Kontominne = Pick<Minne, 'saved' | 'notes' | 'liked' | 'nope' | 'prof' | 'searches'>

/** En ändring säger hur något ska vara, inte vad som hände. Därför gör det inget om den kommer fram två gånger. */
export type Andring =
  | { t: 'sparat'; hem: string; pa: boolean }
  | { t: 'anteckning'; hem: string; text: string }
  | { t: 'svep'; hem: string; d: 'y' | 'n' | null }
  | { t: 'profil'; prof: Profil | null }
  | { t: 'sokning'; filter: Filter; pa: boolean }

export const MAX_ANTECKNING = 20_000
const MAX_ANDRINGAR = 1000
const MAX_FALT = 60

const samma = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const finns = (lista: Filter[], f: Filter) => lista.some((x) => beskriv(x) === beskriv(f))

/** Det som skiljer två minnen. Nya saker kommer äldst först, så att ordningen blir rätt när de läggs till. */
export function andringar(fore: Kontominne, efter: Kontominne): Andring[] {
  const svepet = (m: Kontominne, hem: string) => (m.liked.includes(hem) ? 'y' : m.nope.includes(hem) ? 'n' : null)
  const svepta = new Set([...fore.liked, ...fore.nope, ...efter.liked, ...efter.nope])
  return [
    ...fore.saved.filter((h) => !efter.saved.includes(h)).map((hem): Andring => ({ t: 'sparat', hem, pa: false })),
    ...efter.saved
      .filter((h) => !fore.saved.includes(h))
      .reverse()
      .map((hem): Andring => ({ t: 'sparat', hem, pa: true })),
    ...[...new Set([...Object.keys(fore.notes), ...Object.keys(efter.notes)])]
      .filter((h) => (fore.notes[h] ?? '') !== (efter.notes[h] ?? ''))
      .map((hem): Andring => ({ t: 'anteckning', hem, text: efter.notes[hem] ?? '' })),
    ...[...svepta]
      .filter((h) => svepet(fore, h) !== svepet(efter, h))
      .map((hem): Andring => ({ t: 'svep', hem, d: svepet(efter, hem) })),
    ...(samma(fore.prof, efter.prof) ? [] : [{ t: 'profil', prof: efter.prof } satisfies Andring]),
    ...fore.searches.filter((f) => !finns(efter.searches, f)).map((filter): Andring => ({ t: 'sokning', filter, pa: false })),
    ...efter.searches
      .filter((f) => !finns(fore.searches, f))
      .reverse()
      .map((filter): Andring => ({ t: 'sokning', filter, pa: true })),
  ]
}

function gor(m: Minne, a: Andring): Minne {
  switch (a.t) {
    case 'sparat':
      return a.pa && m.saved.includes(a.hem) ? m : satSparat(m, a.hem, a.pa)
    case 'anteckning': {
      const { [a.hem]: _, ...notes } = m.notes
      return { ...m, notes: a.text ? { ...notes, [a.hem]: a.text } : notes }
    }
    case 'svep': {
      const liked = utan(m.liked, a.hem)
      const nope = utan(m.nope, a.hem)
      return { ...m, liked: a.d === 'y' ? [...liked, a.hem] : liked, nope: a.d === 'n' ? [...nope, a.hem] : nope }
    }
    case 'profil':
      return { ...m, prof: a.prof }
    case 'sokning':
      return a.pa
        ? sparaSokning(m, a.filter)
        : { ...m, searches: m.searches.filter((x) => beskriv(x) !== beskriv(a.filter)) }
  }
}

export const tillampa = (m: Minne, lista: Andring[]) => lista.reduce(gor, m)

const sak = (a: Andring) => `${a.t} ${'hem' in a ? a.hem : a.t === 'sokning' ? beskriv(a.filter) : ''}`

/** Lägger nya ändringar sist och släpper äldre ändringar av samma sak. */
export const koa = (ko: Andring[], nya: Andring[]) =>
  [...ko, ...nya].filter((a, i, alla) => !alla.slice(i + 1).some((b) => sak(b) === sak(a)))

/** Kontots version av det sparade, med det som bara finns i webbläsaren kvar så länge det stämmer. */
export const medKonto = (har: Minne, konto: Kontominne): Minne => ({
  ...konto,
  cmp: har.cmp.filter((h) => konto.saved.includes(h)),
  log: har.log.filter((x) => (x.d === 'y' ? konto.liked : konto.nope).includes(x.id)),
})

const slaIhopText = (a: string, b: string) =>
  !b || a.includes(b) ? a : !a || b.includes(a) ? b : `${a}\n\n${b}`.slice(0, MAX_ANTECKNING)

/** Kontots önskemål gäller. Det som är tomt där fylls i från webbläsaren. */
function slaIhopProfil(konto: Profil | null, har: Profil | null) {
  if (!konto || !har) return { prof: konto ?? har, olika: false }
  const ifyllt = (v: unknown) => (Array.isArray(v) ? v.length > 0 : Boolean(v))
  const falt = ['name', 'rmin', 'max', 'area', 'when', 'feats'] as const
  return {
    prof: Object.fromEntries(falt.map((k) => [k, ifyllt(konto[k]) ? konto[k] : (har[k] ?? konto[k])])) as Profil,
    olika: falt.some((k) => ifyllt(konto[k]) && ifyllt(har[k]) && !samma(konto[k], har[k])),
  }
}

/**
 * Första inloggningen i en webbläsare. Allt på båda sidor behålls, och två olika anteckningar om
 * samma hem hamnar efter varandra. Går att göra om utan att något dubbleras.
 */
export function slaIhop(konto: Kontominne, har: Kontominne): { minne: Kontominne; behollKontots: boolean } {
  const ihop = (a: string[], b: string[]) => [...a, ...b.filter((x) => !a.includes(x))]
  const liked = ihop(konto.liked, har.liked)
  const hem = ihop(Object.keys(konto.notes), Object.keys(har.notes))
  const notes = hem.map((h) => [h, slaIhopText(konto.notes[h] ?? '', har.notes[h] ?? '')] as const)
  const { prof, olika } = slaIhopProfil(konto.prof, har.prof)
  return {
    behollKontots: olika,
    minne: {
      saved: [...har.saved.filter((h) => !konto.saved.includes(h)), ...konto.saved],
      notes: Object.fromEntries(notes.filter(([, text]) => text)),
      liked,
      nope: ihop(konto.nope, har.nope).filter((h) => !liked.includes(h)),
      prof,
      searches: [...har.searches.filter((f) => !finns(konto.searches, f)), ...konto.searches],
    },
  }
}

const kort = (s: string | undefined) => (s ?? '').slice(0, MAX_FALT)

const kortaProfil = (p: Profil): Profil => ({
  name: kort(p.name),
  rmin: kort(p.rmin),
  max: kort(p.max),
  area: kort(p.area),
  when: kort(p.when),
  feats: (p.feats ?? []).slice(0, 20).map(kort),
})

const kortaFilter = (f: Filter) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.slice(0, 80)])) as Filter

function lasAndring(v: unknown): Andring | null {
  if (!arObjekt(v)) return null
  const hem = typeof v.hem === 'string' && v.hem.length <= 200 ? v.hem : null
  switch (v.t) {
    case 'sparat':
      return hem !== null && typeof v.pa === 'boolean' ? { t: 'sparat', hem, pa: v.pa } : null
    case 'anteckning':
      return hem !== null && typeof v.text === 'string' && v.text.length <= MAX_ANTECKNING
        ? { t: 'anteckning', hem, text: v.text }
        : null
    case 'svep':
      return hem !== null && (v.d === 'y' || v.d === 'n' || v.d === null) ? { t: 'svep', hem, d: v.d } : null
    case 'profil': {
      const prof = lasProfil(v.prof)
      return prof ? { t: 'profil', prof: kortaProfil(prof) } : v.prof === null ? { t: 'profil', prof: null } : null
    }
    case 'sokning':
      return arObjekt(v.filter) && typeof v.pa === 'boolean'
        ? { t: 'sokning', filter: kortaFilter(lasFilter(v.filter)), pa: v.pa }
        : null
  }
  return null
}

/** Null om något inte har rätt form. Då sparas ingenting alls. */
export function lasAndringar(v: unknown): Andring[] | null {
  if (!Array.isArray(v) || v.length > MAX_ANDRINGAR) return null
  const lista = v.map(lasAndring)
  return lista.every((a) => a !== null) ? lista : null
}

/** Webbläsarens minne som det skickas till servern. Orimligt långa texter kortas så att resten får plats. */
export function lasKontominne(v: unknown): Kontominne {
  const m = las(JSON.stringify(v))
  return {
    ...m,
    notes: Object.fromEntries(Object.entries(m.notes).map(([h, t]) => [h, t.slice(0, MAX_ANTECKNING)])),
    prof: m.prof && kortaProfil(m.prof),
    searches: m.searches.map(kortaFilter),
  }
}
