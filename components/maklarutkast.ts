'use client'
import type { Formular } from '@/lib/maklare.ts'
import { arObjekt } from '@/lib/minne.ts'
import { lagring } from './lagring'

type Utkast = Record<string, Partial<Formular>>
const INGET: Partial<Formular> = {}

/** Det mäklaren har skrivit men inte sparat, per hem. Det ligger i telefonen tills det sparas, ångras eller tills mäklaren loggar ut. */
export const maklarutkast = lagring<Utkast | null>(
  'lindhe-maklare',
  (json) => {
    const v: unknown = json && JSON.parse(json)
    return arObjekt(v) ? (v as Utkast) : null
  },
  null,
)

export function useUtkast(id: string): [Partial<Formular>, (nytt: Partial<Formular>) => void] {
  const alla = maklarutkast.use()
  return [
    alla?.[id] ?? INGET,
    (nytt) => {
      const { [id]: _, ...andra } = maklarutkast.hamta() ?? {}
      const alla = Object.keys(nytt).length ? { ...andra, [id]: nytt } : andra
      maklarutkast.satt(Object.keys(alla).length ? alla : null)
    },
  ]
}
