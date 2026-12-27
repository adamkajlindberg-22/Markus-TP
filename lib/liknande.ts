import { tillSalu } from './format.ts'
import type { HemKort } from './typer.ts'

const VANLIG_YTA = 60

const likhet = (a: HemKort, b: HemKort) =>
  Number(a.rum === b.rum) * 2 +
  Number(a.omrade === b.omrade) * 2 +
  Number(a.status === b.status) -
  Math.abs((a.boarea ?? VANLIG_YTA) - (b.boarea ?? VANLIG_YTA)) / 20

export const liknande = <T extends HemKort>(h: HemKort, alla: T[]): T[] =>
  alla
    .filter((x) => x.slug !== h.slug && tillSalu(x))
    .sort((a, b) => a.kallordning - b.kallordning)
    .map((hem) => ({ hem, poang: likhet(hem, h) }))
    .sort((a, b) => b.poang - a.poang)
    .slice(0, 3)
    .map((x) => x.hem)
