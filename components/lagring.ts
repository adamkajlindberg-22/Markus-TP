'use client'
import { useSyncExternalStore } from 'react'

/** Ett värde i webbläsarens lagring som sidan ritas om efter, även när det ändras i en annan flik. */
export function lagring<T>(nyckel: string, las: (json: string | null) => T, tomt: T) {
  let nu: { varde: T } | null = null
  const lyssnare = new Set<() => void>()
  const beratta = () => lyssnare.forEach((l) => l())

  function hamta(): T {
    if (!nu) {
      try {
        nu = { varde: las(localStorage.getItem(nyckel)) }
      } catch {
        nu = { varde: tomt } // Webbläsaren tillåter inte lagring. Sidan fungerar ändå tills den stängs.
      }
    }
    return nu.varde
  }

  function satt(varde: T) {
    nu = { varde }
    try {
      if (varde === null) localStorage.removeItem(nyckel)
      else localStorage.setItem(nyckel, JSON.stringify(varde))
    } catch {
      // Se ovan.
    }
    beratta()
  }

  const franAnnanFlik = (e: StorageEvent) => {
    if (e.key !== null && e.key !== nyckel) return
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

  return { hamta, satt, use: () => useSyncExternalStore(lyssna, hamta, () => tomt) }
}

const aldrig = () => () => {}
/** Falskt tills det sparade har lästs, så att ingen möts av "inget sparat" av misstag. */
export const useKlar = () => useSyncExternalStore(aldrig, () => true, () => false)
