import type { HemKort, Hus } from './typer.ts'

export const KARTANS_OMRADE = 'Täby Park'

/** Utsnittet som kartbilden kvarteret.svg visar. */
export const KARTA = { x: 425, y: 85, bredd: 850, hojd: 570 }

export type HusMedHem = Hus & { hem: HemKort[] }

const iKallordning = (hem: HemKort[]) => [...hem].sort((a, b) => a.kallordning - b.kallordning)
const unika = (hem: HemKort[]) => [...new Set(hem.map((h) => h.titel))]

export const husPaKartan = (hus: Hus[], hem: HemKort[]): HusMedHem[] =>
  hus.map((b) => ({ ...b, hem: iKallordning(hem.filter((h) => h.hus === b.slug)) })).filter((b) => b.hem.length > 0)

const forkorta = (t: string) =>
  t.replace('Vintergaloppsgatan', 'Vintergaloppsg.').replace('Norra Parkpromenaden', 'N. Parkpromenaden')

export const nalText = (hem: HemKort[]) =>
  hem.length > 1 ? `${hem[0]!.titel.replace(/ \d.*/, '')}, ${hem.length} hem` : forkorta(hem[0]!.titel)

/** Uppläst namn på nålen. Det börjar med texten som syns, så att röststyrning hittar rätt. */
export const nalNamn = (hem: HemKort[]) => nalText(hem) + (hem.length > 1 ? `: ${unika(hem).join(', ')}` : ', 1 hem')

export const rubrikForHus = (hem: HemKort[]) => {
  const t = unika(hem)
  return t.length < 2 ? (t[0] ?? '') : `${t.slice(0, -1).join(', ')} och ${t.at(-1)}`
}

/** Hem i Täby Park som inte går att peka ut på kartan. */
export const utanHus = (hem: HemKort[]) => iKallordning(hem.filter((h) => h.omrade === KARTANS_OMRADE && !h.hus))

export const utanforOmradet = (hem: HemKort[]) => iKallordning(hem.filter((h) => h.omrade !== KARTANS_OMRADE))

/** Hem som har kommit sedan besökaren senast tittade på kartan. `sedda` är null första gången. */
export const nySedanSist = (sedda: string[] | null, nu: string[]) => (sedda ? nu.filter((s) => !sedda.includes(s)) : [])
