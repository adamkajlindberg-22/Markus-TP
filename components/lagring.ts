'use client'
import { useSyncExternalStore } from 'react'

/** Ett värde i webbläsarens lagring som sidan ritas om efter, även när det ändras i en annan flik. */
export function lagring<T>(nyckel: string, las: (json: string | null) => T, tomt: T) {
  let nu: { json: string | null; varde: T } | null = null
  const lyssnare = new Set<() => void>()
  const beratta = () => lyssnare.forEach((l) => l())

  /** Undefined när webbläsaren inte tillåter lagring. Sidan fungerar ändå tills den stängs. */
  function lagrat() {
    try {
      return localStorage.getItem(nyckel)
    } catch {
      return undefined
    }
  }

  function tolka(json: string | null) {
    try {
      return las(json)
    } catch {
      return tomt
    }
  }

  /** Läser om varje gång lagringen har ändrats, så att en flik aldrig utgår från något gammalt. */
  function hamta(): T {
    const json = lagrat()
    if (json === undefined) return nu ? nu.varde : tomt
    if (!nu || nu.json !== json) nu = { json, varde: tolka(json) }
    return nu.varde
  }

  function satt(varde: T) {
    try {
      if (varde === null) localStorage.removeItem(nyckel)
      else localStorage.setItem(nyckel, JSON.stringify(varde))
    } catch {
      // Lagringen är full eller avstängd. Värdet gäller ändå i den här fliken.
    }
    nu = { json: lagrat() ?? null, varde }
    beratta()
  }

  const franAnnanFlik = (e: StorageEvent) => {
    if (e.key === null || e.key === nyckel) beratta()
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
