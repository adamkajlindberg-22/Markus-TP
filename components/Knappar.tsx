'use client'
import type { ReactNode } from 'react'
import { namn } from '@/lib/format.ts'
import type { Mejlsort } from '@/lib/mejl.ts'
import { satSparat } from '@/lib/minne.ts'
import type { HemKort, Visning } from '@/lib/typer.ts'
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
    <button type="button" className="btn line" onClick={vaxla}>
      {sparat ? 'Sparat' : 'Spara hemmet'}
    </button>
  )
}

type MejlProps = { sort: Mejlsort; hem?: HemKort; visningar?: Visning[]; linje?: boolean; children: ReactNode }

export function MejlKnapp({ sort, hem, visningar, linje, children }: MejlProps) {
  const { skriv } = useSajt()
  return (
    <button type="button" className={linje ? 'btn line' : 'btn'} onClick={() => skriv(sort, hem, visningar)}>
      {children}
    </button>
  )
}
