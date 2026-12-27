import type { HemKort } from './typer.ts'

/** Nycklarna är desamma som prototypen sparar i webbläsaren. */
export type Profil = {
  name?: string
  rmin?: string
  max?: string
  area?: string
  when?: string
  feats?: string[]
}

export type Traff = { hem: HemKort; stammer: string[]; saknar: string[] }

export function jamfor(h: HemKort, p: Profil): Omit<Traff, 'hem'> {
  const stammer: string[] = []
  const saknar: string[] = []
  const prova = (ok: boolean, text: string) => (ok ? stammer : saknar).push(text)
  if (p.rmin) prova((h.rum ?? 0) >= Number(p.rmin), `minst ${p.rmin} rum`)
  if (p.max && h.pris) prova(h.pris <= Number(p.max), 'inom din budget')
  if (p.area) prova(h.omrade === p.area, p.area)
  for (const f of p.feats ?? []) prova(h.egenskaper.includes(f), f.toLowerCase())
  return { stammer, saknar }
}

/** Hem med minst en träff och högst en miss, bäst först. */
export const hemSomPassar = (hem: HemKort[], p: Profil): Traff[] =>
  [...hem]
    .sort((a, b) => a.kallordning - b.kallordning)
    .map((h) => ({ hem: h, ...jamfor(h, p) }))
    .filter((x) => x.stammer.length >= 1 && x.saknar.length <= 1)
    .sort((a, b) => a.saknar.length - b.saknar.length || b.stammer.length - a.stammer.length)
    .slice(0, 5)
