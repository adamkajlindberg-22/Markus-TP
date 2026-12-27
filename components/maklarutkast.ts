'use client'
import { useState } from 'react'
import { arObjekt } from '@/lib/minne.ts'
import { lagring, useKlar } from './lagring'

const INGET = {}

/** Det mäklaren har skrivit men inte sparat, per formulär. Det ligger i telefonen tills det sparas, ångras eller tills mäklaren loggar ut. */
export const maklarutkast = lagring<Record<string, object> | null>(
  'lindhe-maklare',
  (json) => {
    const v: unknown = json && JSON.parse(json)
    return arObjekt(v) ? (v as Record<string, object>) : null
  },
  null,
)

/** Ett formulärs utkast. Ett tomt objekt tar bort det. */
export function useUtkast<T extends object>(nyckel: string): [Partial<T>, (nytt: Partial<T> | ((nu: Partial<T>) => Partial<T>)) => void] {
  const alla = maklarutkast.use()
  return [
    alla?.[nyckel] ?? INGET,
    (nytt) => {
      const { [nyckel]: nu = INGET, ...andra } = maklarutkast.hamta() ?? {}
      const varde = typeof nytt === 'function' ? nytt(nu) : nytt
      const alla = Object.keys(varde).length ? { ...andra, [nyckel]: varde } : andra
      maklarutkast.satt(Object.keys(alla).length ? alla : null)
    },
  ]
}

/** Sant om det fanns något halvskrivet när sidan öppnades. Det går att läsa först i webbläsaren. */
export function useFannsUtkast(finns: boolean) {
  const klar = useKlar()
  const [fanns, setFanns] = useState<boolean | null>(null)
  if (klar && fanns === null) setFanns(finns)
  return fanns === true && finns
}
