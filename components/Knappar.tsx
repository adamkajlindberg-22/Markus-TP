'use client'
import type { ReactNode } from 'react'
import { namn } from '@/lib/format.ts'
import type { Arende, Mejlsort } from '@/lib/mejl.ts'
import { satSparat } from '@/lib/minne.ts'
import type { HemKort } from '@/lib/typer.ts'
import { Ikon } from './Ikon'
import { andra, useMinne } from './minnet'
import { useSajt } from './Sajt'

function useSparat(slug: string) {
  const { visa } = useSajt()
  const sparat = useMinne().saved.includes(slug)
  const vaxla = () => {
    andra((m) => satSparat(m, slug, !sparat))
    visa(sparat ? 'Hemmet är borttaget från Sparat' : 'Hemmet är sparat')
  }
  return [sparat, vaxla] as const
}

export function Hjarta({ hem }: { hem: Pick<HemKort, 'slug' | 'titel' | 'tillagg'> }) {
  const [sparat, vaxla] = useSparat(hem.slug)
  return (
    <button type="button" className="heart" aria-pressed={sparat} aria-label={`Spara ${namn(hem)}`} onClick={vaxla}>
      <Ikon namn="heart" />
    </button>
  )
}

export function SparaKnapp({ slug }: { slug: string }) {
  const [sparat, vaxla] = useSparat(slug)
  return (
    <button type="button" className={sparat ? 'val sparat' : 'val'} onClick={vaxla}>
      <Ikon namn="heart" />
      {sparat ? 'Sparat' : 'Spara hemmet'}
    </button>
  )
}

/** Mobilen öppnar sin egen ruta för delning. Annars kopieras länken. */
export function DelaKnapp({ titel }: { titel: string }) {
  const { visa } = useSajt()
  const dela = async () => {
    const url = location.origin + location.pathname
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: titel, url })
      await navigator.clipboard.writeText(url)
      visa('Länken är kopierad')
    } catch (fel) {
      if (fel instanceof DOMException && fel.name === 'AbortError') return // Besökaren stängde rutan.
      visa('Länken gick inte att kopiera. Den står i adressfältet.')
    }
  }
  return (
    <button type="button" className="val" onClick={dela}>
      <Ikon namn="dela" />
      Dela hemmet
    </button>
  )
}

type MejlProps = Arende & { sort: Mejlsort; linje?: boolean; children: ReactNode }

export function MejlKnapp({ sort, linje, children, ...arende }: MejlProps) {
  const { skriv } = useSajt()
  return (
    <button type="button" className={linje ? 'btn line' : 'btn'} onClick={() => skriv(sort, arende)}>
      {children}
    </button>
  )
}
