export const MINSTA_INSATS = 10
export const VANLIG_INSATS = 15
export const VANLIG_RANTA = 3

const AVDRAGSGRANS = 100_000

type Underlag = {
  pris: number | null
  /** Kontantinsats i procent. */
  insats: number
  /** Ränta i procent. */
  ranta: number
  avgift?: number | null
  driftPerAr?: number | null
}

export type Kalkyl = {
  insatsKr: number
  /** Procent av lånet per år. */
  amorteringssats: 0 | 1 | 2
  amortering: number
  /** Ränta per månad efter avdrag. */
  ranta: number
  avgift: number
  drift: number
  total: number
}

/**
 * Månadskostnad enligt reglerna från 1 april 2026: 2 procent amortering över 70 procents
 * belåning, 1 procent över 50 procent. Ränteavdraget är 30 procent upp till 100 000 kr per år
 * och 21 procent på resten. Amorteringen följer lagen (2026:226) och avdragen Skatteverkets sida om ränteutgifter.
 * Kontrollerat i december 2026.
 */
export function rakna(u: Underlag & { pris: number }): Kalkyl
export function rakna(u: Underlag): Kalkyl | null
export function rakna({ pris, insats, ranta, avgift, driftPerAr }: Underlag): Kalkyl | null {
  if (!pris) return null
  const belaning = 100 - insats
  const lan = (pris * belaning) / 100
  const amorteringssats = belaning > 70 ? 2 : belaning > 50 ? 1 : 0
  const rantaPerAr = (lan * ranta) / 100
  const avdrag = Math.min(rantaPerAr, AVDRAGSGRANS) * 0.3 + Math.max(0, rantaPerAr - AVDRAGSGRANS) * 0.21
  const delar = {
    ranta: (rantaPerAr - avdrag) / 12,
    amortering: (lan * amorteringssats) / 100 / 12,
    avgift: avgift ?? 0,
    drift: (driftPerAr ?? 0) / 12,
  }
  return {
    ...delar,
    amorteringssats,
    insatsKr: (pris * insats) / 100,
    total: delar.ranta + delar.amortering + delar.avgift + delar.drift,
  }
}

export const kalkylnot = (h: { avgift: number | null; drift: number | null; hyrkop: boolean }) =>
  [
    'Räkneexempel efter ränteavdrag på 30 procent, och 21 procent på den del av räntan som är över 100 000 kr per år.',
    h.avgift ? 'Månadsavgiften ingår.' : 'Annonsen anger ingen månadsavgift, så den saknas i summan.',
    h.drift ? 'Uppgiven driftkostnad ingår.' : 'Driftkostnad ingår inte.',
    h.hyrkop && 'Räkneexemplet gäller ett vanligt köp. Hyrköp fungerar annorlunda och ingår inte.',
    'Amorteringen följer reglerna från 1 april 2026. Räntan väljer du själv, och din bank avgör vad som gäller för dig.',
  ]
    .filter(Boolean)
    .join(' ')

/** Så mycket räntan höjs när kalkylen visar vad en dyrare period kostar, i procentenheter. */
export const HOGRE_RANTA = 2

/** Månadskostnadens delar, störst först. Andelen är mot den största och blir stapelns längd. */
export function delarna(k: Pick<Kalkyl, 'ranta' | 'amortering' | 'avgift' | 'drift'>) {
  const delar = [
    { namn: 'Ränta', kr: k.ranta },
    { namn: 'Amortering', kr: k.amortering },
    { namn: 'Avgift', kr: k.avgift },
    { namn: 'Drift', kr: k.drift },
  ].filter((d) => d.kr > 0)
  const storst = Math.max(...delar.map((d) => d.kr))
  return delar.sort((a, b) => b.kr - a.kr).map((d) => ({ ...d, andel: d.kr / storst }))
}
