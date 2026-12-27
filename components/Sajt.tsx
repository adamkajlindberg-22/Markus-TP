'use client'
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { tillSalu } from '@/lib/format.ts'
import { mejl, type Arende, type Mejlsort, type Utkast } from '@/lib/mejl.ts'
import { smak } from '@/lib/smak.ts'
import type { HemKort } from '@/lib/typer.ts'
import { Anmalningsruta } from './Anmalningsruta'
import { borjaSynka, useMinne } from './minnet'
import { borjaSkickaSvep } from './rumsko'

type Sajt = {
  /** Alla hem som går att köpa, i Markus urval. */
  hem: HemKort[]
  /** Hemmen med de här adresserna, även sålda. Hem som inte finns kvar hoppas över. */
  valj: (slugs: string[]) => HemKort[]
  /** Öppnar formuläret till Markus med ett färdigt utkast. */
  skriv: (sort: Mejlsort, arende?: Arende) => void
  /** Kort besked längst ned på skärmen. */
  visa: (text: string) => void
}

const SajtContext = createContext<Sajt | null>(null)

export function useSajt() {
  const sajt = use(SajtContext)
  if (!sajt) throw new Error('useSajt behöver SajtProvider')
  return sajt
}

export function SajtProvider({ hem, children }: { hem: HemKort[]; children: ReactNode }) {
  const minne = useMinne()
  const [besked, setBesked] = useState('')
  const [utkast, setUtkast] = useState<Utkast | null>(null)
  const klocka = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(borjaSynka, [])
  useEffect(borjaSkickaSvep, [])

  const visa = useCallback((text: string) => {
    setBesked(text)
    clearTimeout(klocka.current)
    klocka.current = setTimeout(() => setBesked(''), 2600)
  }, [])

  const sajt = useMemo<Sajt>(() => {
    const valj = (slugs: string[]) => slugs.flatMap((s) => hem.find((h) => h.slug === s) ?? [])
    return {
      hem: hem.filter(tillSalu),
      valj,
      visa,
      skriv: (sort, arende) =>
        setUtkast(
          mejl(sort, {
            ...arende,
            profil: minne.prof,
            sparade: valj(minne.saved),
            smak: smak(valj(minne.liked), valj(minne.nope)),
          }),
        ),
    }
  }, [hem, minne, visa])

  return (
    <SajtContext value={sajt}>
      {children}
      {utkast && <Anmalningsruta utkast={utkast} stang={() => setUtkast(null)} />}
      <div role="status">{besked && <div className="toast">{besked}</div>}</div>
    </SajtContext>
  )
}
