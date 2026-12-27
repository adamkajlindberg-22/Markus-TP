'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import type { Hamtning as Data } from '@/lib/maklare-sql.ts'
import { tidskort } from '@/lib/tid.ts'
import { useUppdrag } from './uppdrag'

const antal = (n: number, en: string, flera: string) => (n ? [n === 1 ? `1 ${en}` : `${n} ${flera}`] : [])

const resultat = (h: Data) => {
  const delar = [
    ...antal(h.nya, 'nytt hem ligger bland utkasten', 'nya hem ligger bland utkasten'),
    ...antal(h.andrade, 'hem uppdaterades', 'hem uppdaterades'),
  ]
  return delar.length ? `${delar.join(' och ')}.` : 'Inget hade ändrats.'
}

/** Visar när hemmen senast hämtades från Mäklarringen, vad som gick fel och knappen som hämtar igen. */
export function Hamtning({ hamtning: h, senastLyckad }: { hamtning: Data | null; senastLyckad: string | null }) {
  const router = useRouter()
  const { utfor } = useUppdrag()
  // Starttiden för den hämtning som fanns när knappen trycktes. En ny tid betyder att den nya har kommit igång.
  const [fore, setFore] = useState<string | null | undefined>(undefined)
  const vantar = fore !== undefined && (h?.start ?? null) === fore
  const pagar = vantar || (h !== null && !h.klar && !h.fel)
  if (fore !== undefined && !vantar && !pagar) setFore(undefined)

  useEffect(() => {
    if (!pagar) return
    const klocka = setInterval(() => router.refresh(), 2000)
    // Kommer hämtningen aldrig igång ska knappen gå att trycka på igen.
    const slut = setTimeout(() => setFore(undefined), 30_000)
    return () => {
      clearInterval(klocka)
      clearTimeout(slut)
    }
  }, [pagar, router])

  return (
    <section className={h?.fel && !pagar ? 'publ hamt fick-fel' : 'publ hamt'} aria-label="Hämtning från Mäklarringen">
      <div role="status">
        {pagar ? (
          <p>
            <b>Hämtar hemmen från Mäklarringen.</b> Det tar oftast mindre än en minut. Du kan fortsätta under tiden.
          </p>
        ) : h?.fel ? (
          <p>
            <b>Hemmen gick inte att hämta från Mäklarringen {tidskort(h.start)}.</b> {h.fel} Inget på sidan har ändrats.
            {senastLyckad && ` Uppgifterna från ${tidskort(senastLyckad)} ligger kvar.`}
          </p>
        ) : h ? (
          <p>
            <b>Hämtat från Mäklarringen {tidskort(h.start)}.</b> {resultat(h)}
          </p>
        ) : (
          <p>Hemmen har inte hämtats från Mäklarringen än.</p>
        )}
      </div>
      <div className="row">
        <button
          type="button"
          className="btn line"
          aria-disabled={pagar || undefined}
          onClick={async () => {
            if (pagar) return
            setFore(h?.start ?? null)
            if (!(await utfor({ gor: 'hamta' })).ok) setFore(undefined)
          }}
        >
          Hämta nu
        </button>
      </div>
    </section>
  )
}
