'use client'
import { arObjekt } from '@/lib/minne.ts'
import type { Rumsvar } from '@/lib/sveprum-sql.ts'
import { brytEfter, ensam } from './ensam'
import { lagring } from './lagring'

/** Ett svep som inte har kommit fram till rummet än. Null ångrar. */
export type Svep = { id: string; hem: string; d: 'y' | 'n' | null }

const arSvep = (v: unknown): v is Svep => arObjekt(v) && typeof v.id === 'string' && typeof v.hem === 'string' && (v.d === 'y' || v.d === 'n' || v.d === null)

/** Svepen som väntar, per rum. De ligger i webbläsaren, så att de finns kvar om sidan stängs utan uppkoppling. */
export const rumsko = lagring<Record<string, Svep[]> | null>(
  'lindhe-rum',
  (json) => {
    const v: unknown = json && JSON.parse(json)
    return arObjekt(v) ? Object.fromEntries(Object.entries(v).map(([kod, ko]) => [kod, Array.isArray(ko) ? ko.filter(arSvep) : []])) : null
  },
  null,
)

export const vantande = (kod: string): Svep[] => rumsko.hamta()?.[kod] ?? []

function satt(kod: string, ko: Svep[]) {
  const { [kod]: _, ...andra } = rumsko.hamta() ?? {}
  const nytt = ko.length ? { ...andra, [kod]: ko } : andra
  rumsko.satt(Object.keys(nytt).length ? nytt : null)
}
export const laggIKon = (kod: string, hem: string, d: Svep['d']) => satt(kod, [...vantande(kod), { id: `${Date.now()}-${Math.random()}`, hem, d }])
export const glomRummet = (kod: string) => satt(kod, [])

export async function fragaRummet(kod: string, data?: object): Promise<Rumsvar> {
  const r = await fetch(`/api/svep/${kod}`, {
    ...(data && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), keepalive: true }),
    signal: brytEfter(10_000),
  })
  if (!r.ok) throw new Error(String(r.status))
  return r.json()
}

/** Skickar det som väntar, ett svep i taget och i ordning. `nar` får varje svar när svepet har tagits ur kön. */
export const skickaVantande = (kod: string, nar?: (svar: Rumsvar) => void): Promise<void> =>
  ensam(async () => {
    for (let forst; (forst = vantande(kod)[0]); ) {
      const { id, hem, d } = forst
      const svar = await fragaRummet(kod, { gor: 'svep', hem, d })
      // Den som inte är med längre har inga svep att skicka.
      satt(kod, svar.lage === 'med' ? vantande(kod).filter((x) => x.id !== id) : [])
      nar?.(svar)
    }
  }, `lindhe-rum-${kod}`)

/** Skickar svep som blivit kvar, oavsett vilken sida besökaren är på. */
export function borjaSkickaSvep() {
  const varv = () => {
    for (const kod of Object.keys(rumsko.hamta() ?? {})) skickaVantande(kod).catch(() => {}) // Nytt försök om en stund.
  }
  varv()
  const klocka = setInterval(varv, 15_000)
  addEventListener('online', varv)
  return () => {
    clearInterval(klocka)
    removeEventListener('online', varv)
  }
}
