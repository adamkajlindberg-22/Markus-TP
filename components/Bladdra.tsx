'use client'
import Image from 'next/image'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { Bild, Foto } from '@/lib/typer.ts'
import { Ikon } from './Ikon'
import { lugnt } from './rorelse'

/** Mellanrummet i raden, samma som i globals.css. */
const MELLAN = 10

function useBladdra() {
  const ram = useRef<HTMLDivElement>(null)
  const [vid, setVid] = useState({ borjan: true, slutet: false, nr: 0 })

  useEffect(() => {
    const r = ram.current
    if (!r) return
    const kolla = () => {
      const borjan = r.scrollLeft < 5
      const slutet = r.scrollLeft + r.clientWidth > r.scrollWidth - 5
      const nr = Math.round(r.scrollLeft / ((r.firstElementChild as HTMLElement).offsetWidth + MELLAN))
      setVid((nu) => (nu.borjan === borjan && nu.slutet === slutet && nu.nr === nr ? nu : { borjan, slutet, nr }))
    }
    const storlek = new ResizeObserver(kolla)
    storlek.observe(r)
    r.addEventListener('scroll', kolla, { passive: true })
    return () => {
      storlek.disconnect()
      r.removeEventListener('scroll', kolla)
    }
  }, [])

  const till = (nr: number) => {
    const r = ram.current
    r?.scrollTo({ left: nr * ((r.firstElementChild as HTMLElement).offsetWidth + MELLAN), behavior: lugnt() ? 'instant' : 'smooth' })
  }

  const steg = (d: 1 | -1) => {
    const r = ram.current
    const forsta = r?.firstElementChild as HTMLElement | null
    if (r && forsta) r.scrollBy({ left: d * (forsta.offsetWidth + MELLAN), behavior: lugnt() ? 'instant' : 'smooth' })
  }

  return {
    nr: vid.nr,
    till,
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

type BildspelProps = { namn: string; bilder: (Bild | Foto)[]; plan?: Bild | null }

const punkten = (b: Bild | Foto) => ('punkt' in b ? b.punkt : null)
const rummet = (b: Bild | Foto) => ('rum' in b && b.rum) || b.alt

/**
 * Fotona i den ordning man går genom hemmet. Har mäklaren pekat ut dem på planritningen visas den bredvid, med
 * en siffra för varje foto och den man ser just nu ifylld.
 */
export function Bildspel({ namn, bilder, plan }: BildspelProps) {
  const { pilar, rad, nr, till } = useBladdra()
  const tur = plan && bilder.some(punkten) ? plan : null
  const nu = bilder[nr]
  return (
    <div className={tur ? 'gal tur' : 'gal'}>
      <div className="gs" aria-label={`Bilder på ${namn}`} {...rad}>
        {bilder.map((b, i) => (
          <div key={b.fil} className={b.typ === 'planritning' ? 'ph plan' : 'ph'}>
            <Image
              src={b.fil}
              alt={b.alt}
              width={b.bredd}
              height={b.hojd}
              sizes={tur ? '(max-width: 1080px) 100vw, 66vw' : '(max-width: 906px) 100vw, 780px'}
              preload={i === 0}
              fetchPriority={i === 0 ? 'high' : undefined}
              loading={i === 0 ? undefined : 'lazy'}
            />
          </div>
        ))}
      </div>
      {bilder.length > 1 && pilar('bild')}
      {tur && (
        <nav className="ritning" aria-label="Fotona på planritningen">
          <div className="punktyta" style={{ '--form': tur.bredd / tur.hojd } as CSSProperties}>
            <Image src={tur.fil} alt="" width={tur.bredd} height={tur.hojd} sizes="(max-width: 1080px) 90vw, 30vw" />
            {bilder.map((b, i) => {
              const p = punkten(b)
              return (
                p && (
                  <button
                    key={b.fil}
                    type="button"
                    className="prick"
                    aria-label={`Bild ${i + 1}, ${rummet(b)}`}
                    aria-current={i === nr || undefined}
                    style={{ left: `${p.x}%`, top: `${p.y}%` }}
                    onClick={() => till(i)}
                  >
                    {i + 1}
                  </button>
                )
              )
            })}
          </div>
          <p className="var" aria-live="polite">
            {nu && `${nr + 1} av ${bilder.length}: ${rummet(nu)}`}
          </p>
        </nav>
      )}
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
