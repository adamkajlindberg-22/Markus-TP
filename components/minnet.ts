'use client'
import { useSyncExternalStore } from 'react'
import { MINNESNYCKEL, TOMT_MINNE, las, type Minne } from '@/lib/minne.ts'

let nu: Minne | null = null
const lyssnare = new Set<() => void>()
const beratta = () => lyssnare.forEach((l) => l())

function hamta(): Minne {
  if (!nu) {
    try {
      nu = las(localStorage.getItem(MINNESNYCKEL))
    } catch {
      nu = TOMT_MINNE // Webbläsaren tillåter inte lagring. Sidan fungerar ändå tills den stängs.
    }
  }
  return nu
}

/** Ändrar det besökaren sparat. I etapp 2 flyttas det till kontot i databasen. */
export function andra(gor: (m: Minne) => Minne) {
  nu = gor(hamta())
  try {
    localStorage.setItem(MINNESNYCKEL, JSON.stringify(nu))
  } catch {
    // Se ovan.
  }
  beratta()
}

const franAnnanFlik = (e: StorageEvent) => {
  if (e.key !== null && e.key !== MINNESNYCKEL) return
  nu = null
  beratta()
}

function lyssna(l: () => void) {
  if (!lyssnare.size) addEventListener('storage', franAnnanFlik)
  lyssnare.add(l)
  return () => {
    lyssnare.delete(l)
    if (!lyssnare.size) removeEventListener('storage', franAnnanFlik)
  }
}

export const useMinne = () => useSyncExternalStore(lyssna, hamta, () => TOMT_MINNE)

const aldrig = () => () => {}
/** Falskt tills det sparade har lästs, så att ingen möts av "inget sparat" av misstag. */
export const useKlar = () => useSyncExternalStore(aldrig, () => true, () => false)
