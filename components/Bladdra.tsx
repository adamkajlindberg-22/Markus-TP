'use client'
import Image from 'next/image'
import { useState, ViewTransition, type CSSProperties } from 'react'
import type { Bild, Foto } from '@/lib/typer.ts'
import { Helskarm } from './Helskarm'
import { Ikon } from './Ikon'
import { useBladdra } from './useBladdra'

type BildspelProps = { slug: string; namn: string; bilder: (Bild | Foto)[]; plan?: Bild | null }

const punkten = (b: Bild | Foto) => ('punkt' in b ? b.punkt : null)
const rummet = (b: Bild | Foto) => ('rum' in b && b.rum) || b.alt

/**
 * Fotona i den ordning man går genom hemmet. Har mäklaren pekat ut dem på planritningen visas den bredvid, med
 * en siffra för varje foto och den man ser just nu ifylld.
 */
export function Bildspel({ slug, namn, bilder, plan }: BildspelProps) {
  const [oppen, setOppen] = useState<number | null>(null)
  const { pilar, rad, nr, till } = useBladdra()
  const tur = plan && bilder.some(punkten) ? plan : null
  const nu = bilder[nr]
  const alla = plan && !bilder.includes(plan) ? [...bilder, plan] : bilder
  return (
    <div className={tur ? 'gal tur' : 'gal'}>
      <div className="gs" aria-label={`Bilder på ${namn}`} {...rad}>
        {bilder.map((b, i) => {
          const ram = (
            <div key={b.fil} className={b.typ === 'planritning' ? 'ph plan' : 'ph'} onClick={() => setOppen(i)}>
              <Image
                src={b.fil}
                alt={b.alt}
                width={b.bredd}
                height={b.hojd}
                sizes={tur ? '(max-width: 1080px) 100vw, 66vw' : '(max-width: 760px) 100vw, 68vw'}
                preload={i === 0}
                fetchPriority={i === 0 ? 'high' : undefined}
                loading={i === 0 ? undefined : 'lazy'}
              />
            </div>
          )
          // Fotot på kortet i listan växer fram till det här.
          return i ? (
            ram
          ) : (
            <ViewTransition key={b.fil} name={`foto-${slug}`} default="none" share="auto">
              {ram}
            </ViewTransition>
          )
        })}
      </div>
      <button type="button" className="oppna" onClick={() => setOppen(nr)}>
        <Ikon namn="stor" />
        {/* På mobilen syns bara antalet, men skärmläsaren får hela meningen. */}
        <span>
          <span className="lang">Visa </span>
          {alla.length > 1 ? `${alla.length} bilder` : 'bilden'}
          <span className="lang"> i helskärm</span>
        </span>
      </button>
      {bilder.length > 1 && pilar('bild')}
      {oppen !== null && (
        <Helskarm
          namn={namn}
          bilder={alla}
          start={oppen}
          stang={(sist) => {
            setOppen(null)
            till(Math.min(sist, bilder.length - 1), true)
          }}
        />
      )}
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
