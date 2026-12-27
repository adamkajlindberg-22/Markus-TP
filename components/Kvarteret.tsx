'use client'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { namn } from '@/lib/format.ts'
import { KARTA, KARTANS_OMRADE, husPaKartan, nalNamn, nalText, rubrikForHus, utanHus, utanforOmradet } from '@/lib/kvarter.ts'
import { BAS } from '@/lib/testversion.ts'
import type { Hus } from '@/lib/typer.ts'
import { Mini } from './Kort'
import { useSajt } from './Sajt'

/** I testversionen läses det valda hemmet i webbläsaren, eftersom ingen server ser adressen. */
export function KvarteretUrAdressen({ hus }: { hus: Hus[] }) {
  const start = useSearchParams().get('hem') ?? undefined
  return <Kvarteret key={start} hus={hus} niva={1} start={start} />
}

/** Kartan i skymning. `start` är hemmet vars hus ska vara valt från början. */
export function Kvarteret({ hus, niva, start }: { hus: Hus[]; niva: 1 | 2; start?: string }) {
  const { hem } = useSajt()
  const lysande = useMemo(() => husPaKartan(hus, hem), [hus, hem])
  const husFor = (slug?: string) => lysande.find((b) => b.hem.some((h) => h.slug === slug))
  const [valt, setValt] = useState(() => (husFor(start) ?? husFor(hem.find((h) => h.hus)?.slug))?.slug)
  const nu = lysande.find((b) => b.slug === valt)
  const ram = useRef<HTMLDivElement>(null)

  // På mobilen är kartan bredare än skärmen, så det valda huset rullas fram.
  useEffect(() => {
    const r = ram.current
    const nal = start && r?.querySelector<HTMLElement>('.pin[aria-pressed=true]')
    if (r && nal) r.scrollLeft = nal.offsetLeft - r.clientWidth / 2
  }, [start])

  const Rubrik = `h${niva}` as const
  const Under = niva === 1 ? 'h2' : 'h3'
  const utanAdress = utanHus(hem)
  const utanfor = utanforOmradet(hem)

  return (
    <section className="kv" id="kvarteret">
      <div className="head">
        <Rubrik>Där det lyser finns ett hem till salu</Rubrik>
        <p>
          Täby Park växer fram på den gamla galoppbanan. Tryck på ett upplyst hus och se vad som finns bakom fönstren.
        </p>
      </div>
      <div className="kvb">
        <div className="mapw" ref={ram} tabIndex={0} role="group" aria-label={`Karta över ${KARTANS_OMRADE}`}>
          <div className="map">
            <img src={`${BAS}/bilder/kvarteret.svg`} alt="" width={KARTA.bredd} height={KARTA.hojd} loading={niva === 1 ? 'eager' : 'lazy'} />
            <svg viewBox={`0 0 ${KARTA.bredd} ${KARTA.hojd}`} aria-hidden="true">
              <g transform={`translate(${-KARTA.x} ${-KARTA.y})`}>
                {lysande.map((b) => (
                  <path key={b.slug} d={b.form} className={b.slug === valt ? 'on' : undefined} onClick={() => setValt(b.slug)} />
                ))}
              </g>
            </svg>
            {lysande.map((b) => (
              <button
                key={b.slug}
                type="button"
                className="pin"
                aria-pressed={b.slug === valt}
                aria-label={nalNamn(b.hem)}
                style={{
                  left: `${((b.nalX - KARTA.x) / KARTA.bredd) * 100}%`,
                  top: `${((b.nalY - KARTA.y - 4) / KARTA.hojd) * 100}%`,
                }}
                onClick={() => setValt(b.slug)}
              >
                {nalText(b.hem)}
              </button>
            ))}
          </div>
        </div>
        <div className="side" aria-live="polite">
          {nu && (
            <>
              <Under>{rubrikForHus(nu.hem)}</Under>
              <ul>
                {nu.hem.map((h) => (
                  <li key={h.slug}>
                    <Mini hem={h} />
                  </li>
                ))}
              </ul>
              {nu.lageUngefarligt && <p>Läget är ungefärligt.</p>}
            </>
          )}
          {utanAdress.length > 0 && (
            <p>
              {utanAdress.length === 1 ? 'Ett' : utanAdress.length} hem i {KARTANS_OMRADE} har ingen adress ännu:{' '}
              {utanAdress.map((h, i) => (
                <span key={h.slug}>
                  {i > 0 && ', '}
                  <Link href={`/hem/${h.slug}`}>{namn(h)}</Link>
                </span>
              ))}
              .
            </p>
          )}
        </div>
      </div>
      {utanfor.length > 0 && (
        <div className="utanf">
          <Under>Hem utanför {KARTANS_OMRADE}</Under>
          <ul>
            {utanfor.map((h) => (
              <li key={h.slug}>
                <Mini hem={h} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="osm">
        Kartdata ©{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
          OpenStreetMap contributors
        </a>
        . Hushöjder och fönster är förenklade.
      </p>
    </section>
  )
}
