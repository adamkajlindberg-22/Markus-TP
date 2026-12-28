'use client'
import Image from 'next/image'
import { useEffect, useRef, useState, ViewTransition } from 'react'
import type { HemKort } from '@/lib/typer.ts'
import { Foto } from './Foto'

type Props = { hem: Pick<HemKort, 'slug' | 'bild' | 'bild2'>; sizes: string; direkt?: boolean }

/** Kortets foto. Med mus tonas nästa foto fram, och det hämtas först när någon pekar på kortet. */
export function Kortfoto({ hem, sizes, direkt }: Props) {
  const ram = useRef<HTMLDivElement>(null)
  const [pekat, setPekat] = useState(false)

  useEffect(() => {
    // Hela kortet är en länk som ligger ovanpå fotot, så det är kortet som märker musen.
    const kort = ram.current?.closest('article')
    const peka = (e: PointerEvent) => e.pointerType === 'mouse' && setPekat(true)
    kort?.addEventListener('pointerenter', peka)
    return () => kort?.removeEventListener('pointerenter', peka)
  }, [])

  return (
    <div ref={ram} className="kortfoto">
      <ViewTransition name={`foto-${hem.slug}`} default="none" share="auto">
        <Foto bild={hem.bild} sizes={sizes} direkt={direkt} />
      </ViewTransition>
      {pekat && hem.bild2 && (
        <Image className="andra" src={hem.bild2.fil} alt="" width={hem.bild2.bredd} height={hem.bild2.hojd} sizes={sizes} />
      )}
    </div>
  )
}
