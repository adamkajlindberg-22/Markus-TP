'use client'
import Image from 'next/image'
import { useEffect, useRef } from 'react'
import type { Bild } from '@/lib/typer.ts'
import { Ikon } from './Ikon'
import { useBladdra } from './useBladdra'

type Props = {
  namn: string
  bilder: Bild[]
  start: number
  /** Får numret på bilden som visades sist. */
  stang: (sist: number) => void
}

/** Alla bilder i hela fönstret. Går att bläddra med fingret, pilarna, piltangenterna och miniatyrerna. */
export function Helskarm({ namn, bilder, start, stang }: Props) {
  const ruta = useRef<HTMLDialogElement>(null)
  const { nr, till, pilar, rad } = useBladdra(0)
  const nu = bilder[nr]

  useEffect(() => {
    ruta.current?.showModal()
    till(start, true)
    // Bara när rutan öppnas. Sedan bläddrar besökaren själv.
  }, [])

  // På hela fönstret, för fokus försvinner från rutan när en pil slås av vid sista bilden.
  const tangent = rad.onKeyDown
  useEffect(() => {
    addEventListener('keydown', tangent)
    return () => removeEventListener('keydown', tangent)
  })

  return (
    <dialog ref={ruta} className="hel" aria-label={`Bilder på ${namn}`} onClose={() => stang(nr)}>
      <div className="hel-topp">
        <p>{namn}</p>
        <p className="raknare" aria-live="polite">
          {nr + 1} av {bilder.length}
        </p>
        <button type="button" className="rnd" aria-label="Stäng" onClick={() => ruta.current?.close()}>
          <Ikon namn="x" />
        </button>
      </div>
      <div className="hel-rad" ref={rad.ref} tabIndex={0} role="group" aria-label="Bilderna">
        {bilder.map((b, i) => (
          <div key={b.fil} className={b.typ === 'planritning' ? 'plan' : undefined}>
            <Image src={b.fil} alt={b.alt} width={b.bredd} height={b.hojd} sizes="100vw" loading={i === start ? 'eager' : 'lazy'} />
          </div>
        ))}
      </div>
      <div className="hel-fot">
        <p className="bildtext">{nu?.alt}</p>
        {bilder.length > 1 && (
          <>
            <ul>
              {bilder.map((b, i) => (
                <li key={b.fil}>
                  <button type="button" aria-label={`Bild ${i + 1}, ${b.alt}`} aria-current={i === nr || undefined} onClick={() => till(i)}>
                    <Image src={b.fil} alt="" width={b.bredd} height={b.hojd} sizes="80px" />
                  </button>
                </li>
              ))}
            </ul>
            {pilar('bild')}
          </>
        )}
      </div>
    </dialog>
  )
}
