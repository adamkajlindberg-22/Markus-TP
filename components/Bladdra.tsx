'use client'
import Image from 'next/image'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Bild } from '@/lib/typer.ts'
import { Ikon } from './Ikon'
import { lugnt } from './rorelse'

function useBladdra() {
  const ram = useRef<HTMLDivElement>(null)
  const [vid, setVid] = useState({ borjan: true, slutet: false })

  useEffect(() => {
    const r = ram.current
    if (!r) return
    const kolla = () => {
      const borjan = r.scrollLeft < 5
      const slutet = r.scrollLeft + r.clientWidth > r.scrollWidth - 5
      setVid((nu) => (nu.borjan === borjan && nu.slutet === slutet ? nu : { borjan, slutet }))
    }
    const storlek = new ResizeObserver(kolla)
    storlek.observe(r)
    r.addEventListener('scroll', kolla, { passive: true })
    return () => {
      storlek.disconnect()
      r.removeEventListener('scroll', kolla)
    }
  }, [])

  const steg = (d: 1 | -1) => {
    const r = ram.current
    const forsta = r?.firstElementChild as HTMLElement | null
    if (r && forsta) r.scrollBy({ left: d * (forsta.offsetWidth + 10), behavior: lugnt() ? 'instant' : 'smooth' })
  }

  return {
    pilar: (vad: string) => (
      <div className="arr">
        <button type="button" aria-label={`Föregående ${vad}`} disabled={vid.borjan} onClick={() => steg(-1)}>
          <Ikon namn="l" />
        </button>
        <button type="button" aria-label={`Nästa ${vad}`} disabled={vid.slutet} onClick={() => steg(1)}>
          <Ikon namn="r" />
        </button>
      </div>
    ),
    rad: {
      ref: ram,
      tabIndex: 0,
      role: 'group',
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
        e.preventDefault()
        steg(e.key === 'ArrowRight' ? 1 : -1)
      },
    },
  }
}

export function Bildspel({ namn, bilder }: { namn: string; bilder: Bild[] }) {
  const { pilar, rad } = useBladdra()
  return (
    <div className="gal">
      <div className="gs" aria-label={`Bilder på ${namn}`} {...rad}>
        {bilder.map((b, i) => (
          <div key={b.fil} className={b.typ === 'planritning' ? 'ph plan' : 'ph'}>
            <Image
              src={b.fil}
              alt={b.alt}
              width={b.bredd}
              height={b.hojd}
              sizes="(max-width: 906px) 100vw, 780px"
              preload={i === 0}
              fetchPriority={i === 0 ? 'high' : undefined}
              loading={i === 0 ? undefined : 'lazy'}
            />
          </div>
        ))}
      </div>
      {bilder.length > 1 && pilar('bild')}
    </div>
  )
}

const OMDOMEN = [
  [
    'Hela tiden återkoppling. Ärlig och lugn. Lösningsfokuserad men också väldigt vänlig. Markus håller inte på och pratar vitt och brett vad han gör och har gjort utan hans professionalitet genomsyrar hans sätt att arbeta.',
    'Säljare i Skarpäng, november 2026',
  ],
  [
    'Att sälja sitt hem är ingen liten sak. Mycket ska stämma - osäkerhet och tvivel tävlar med längtan mot det nya. I min process var Markus ovärderlig. Med stort engagemang, lyhördhet och lugn lotsade han affären i hamn.',
    'Säljare i Täby Park, augusti 2026',
  ],
  [
    'Lyhörd, hårt arbetande, alltid positiv och tillmötesgående. Vi skulle gärna sälja med Markus igen.',
    'Säljare i Hägernäs, december 2026',
  ],
  [
    'Som mäklare själv har jag höga krav – och Markus levererade på alla punkter. Proffsig, trygg, påläst och alltid ett steg före.',
    'Säljare i Kragstalund, juli 2025',
  ],
  [
    'Lugn, trygg, lyhörd, noggrann och samtidigt bra på sälj. Rekommenderar starkt.',
    'Säljare i Roslags Näsby, november 2026',
  ],
] as const

export function Omdomen() {
  const { pilar, rad } = useBladdra()
  return (
    <section className="sec rev">
      <div className="head">
        <h2>Så säger säljarna</h2>
        {pilar('omdöme')}
      </div>
      <div className="scr" aria-label="Omdömen" {...rad}>
        {OMDOMEN.map(([text, vem]) => (
          <blockquote key={vem}>
            <p>”{text}”</p>
            <footer>{vem}</footer>
          </blockquote>
        ))}
      </div>
      <p className="note" style={{ marginTop: 22 }}>
        Omdömen från Booli. Några är förkortade.
      </p>
    </section>
  )
}
