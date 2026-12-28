'use client'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { DYGN, farger, klockslag, minutNu, skede, solbana, solen, solpunkt, soltider, tidpunkt } from '@/lib/dygn.ts'
import { namn } from '@/lib/format.ts'
import { KARTA, KARTANS_OMRADE, husPaKartan, nalNamn, nalText, nySedanSist, rubrikForHus, utanHus, utanforOmradet } from '@/lib/kvarter.ts'
import { BAS } from '@/lib/testversion.ts'
import type { Hus } from '@/lib/typer.ts'
import { Ikon } from './Ikon'
import { kartminne } from './kartminne'
import { Mini } from './Kort'
import { Reglage } from './Reglage'
import { useSajt } from './Sajt'

/** I testversionen läses det valda hemmet i webbläsaren, eftersom ingen server ser adressen. */
export function KvarteretUrAdressen({ hus }: { hus: Hus[] }) {
  const start = useSearchParams().get('hem') ?? undefined
  return <Kvarteret key={start} hus={hus} niva={1} start={start} />
}

const RUTA = `${KARTA.x} ${KARTA.y} ${KARTA.bredd} ${KARTA.hojd}`

/** Innan webbläsaren vet vad klockan är visas kartan i skymning. */
const SKYMNING = -5

/** Huset ser ut som de andra husen, tills det tänds. */
const slackt = (slug: string) => ({
  [`--ljus-${slug}`]: 'var(--k-fonster)',
  [`--husvagg-${slug}`]: 'var(--k-vagg)',
  [`--husskugga-${slug}`]: 'var(--k-skugga)',
  [`--hustak-${slug}`]: 'var(--k-tak)',
})

/** När dygnet spelas upp går tio minuter på så här många millisekunder. */
const TAKT = 110

/** Klockan i Täby, eller tiden som besökaren har valt med reglaget. */
function useKlocka(start?: number) {
  const [nu, setNu] = useState(start)
  const [vald, setVald] = useState<number | null>(null)
  const [spelar, setSpelar] = useState(false)
  useEffect(() => {
    if (!spelar) return
    let kvar = DYGN / 10
    const takt = setInterval(() => {
      if (kvar-- > 0) return setVald((v) => ((v ?? 0) + 10) % DYGN)
      // Ett helt dygn har gått, så kartan är tillbaka där den började.
      setSpelar(false)
    }, TAKT)
    return () => clearInterval(takt)
  }, [spelar])
  useEffect(() => {
    const stall = () => setNu(Date.now())
    stall()
    const klocka = setInterval(stall, 30_000)
    return () => clearInterval(klocka)
  }, [])
  const idag = nu === undefined ? null : minutNu(nu)
  const dag = idag?.dag
  const sol = useMemo(() => (dag ? { ...soltider(dag), bana: solbana(dag) } : null), [dag])
  if (!idag || !sol) return null
  const minut = vald ?? idag.minut
  const vid = tidpunkt(idag.dag, minut)
  const valj = (ny: number | null) => {
    setSpelar(false)
    setVald(ny)
  }
  const spela = () => {
    setVald(minut - (minut % 10))
    setSpelar(!spelar)
  }
  return { minut, skede: skede(vid), sol, laget: solen(vid), vald: vald !== null, valj, spelar, spela }
}

/** Hem som är nya sedan förra besöket. De är släckta tills kartan syns och tänds då. */
function useNytanda(slugs: string[], ram: React.RefObject<HTMLElement | null>) {
  const [nya, setNya] = useState<{ slugs: string[]; tanda: boolean }>({ slugs: [], tanda: false })
  const nyckel = slugs.join()
  useEffect(() => {
    const alla = nyckel ? nyckel.split(',') : []
    const slugs = nySedanSist(kartminne.hamta(), alla)
    setNya((x) => (slugs.length ? { slugs, tanda: false } : x))
    let vanta: ReturnType<typeof setTimeout>
    const syns = new IntersectionObserver(
      ([x]) => {
        if (!x?.isIntersecting) return
        syns.disconnect()
        vanta = setTimeout(() => {
          setNya((y) => ({ ...y, tanda: true }))
          kartminne.satt(alla)
        }, 900)
      },
      { threshold: 0.4 },
    )
    if (ram.current) syns.observe(ram.current)
    return () => {
      syns.disconnect()
      clearTimeout(vanta)
    }
  }, [nyckel, ram])
  return nya
}

/** Kartbilden är stor. På startsidan hämtas den först när besökaren närmar sig den. */
function useNara(ram: React.RefObject<HTMLElement | null>, direkt: boolean) {
  const [nara, setNara] = useState(direkt)
  useEffect(() => {
    if (!ram.current) return
    const o = new IntersectionObserver(([x]) => x?.isIntersecting && setNara(true), { rootMargin: '600px' })
    o.observe(ram.current)
    return () => o.disconnect()
  }, [ram])
  return nara
}

type Props = {
  hus: Hus[]
  niva: 1 | 2
  /** Hemmet vars hus ska vara valt från början. */
  start?: string
  /** Tiden på servern, så att kartan har rätt ljus redan när sidan ritas. */
  nu?: number
}

/** Kartan där ljuset följer klockan i Täby. */
export function Kvarteret({ hus, niva, start, nu: servertid }: Props) {
  const { hem } = useSajt()
  const lysande = useMemo(() => husPaKartan(hus, hem), [hus, hem])
  const husFor = (slug?: string) => lysande.find((b) => b.hem.some((h) => h.slug === slug))
  const [valt, setValt] = useState(() => (husFor(start) ?? husFor(hem.find((h) => h.hus)?.slug))?.slug)
  const nu = lysande.find((b) => b.slug === valt)
  const ram = useRef<HTMLDivElement>(null)
  const klocka = useKlocka(servertid)
  const reglage = useRef<HTMLInputElement>(null)
  const nara = useNara(ram, niva === 1)
  const nya = useNytanda(
    lysande.flatMap((b) => b.hem.map((h) => h.slug)),
    ram,
  )
  const nyaHem = lysande.flatMap((b) => b.hem.filter((h) => nya.slugs.includes(h.slug)))
  const harNytt = (slug: string) => nyaHem.some((h) => h.hus === slug)
  const slackta = hus.filter((b) => !lysande.some((l) => l.slug === b.slug) || (harNytt(b.slug) && !nya.tanda))
  const f = farger(klocka?.laget.hojd ?? SKYMNING)
  const sol = klocka && klocka.laget.hojd > 0 ? solpunkt(klocka.laget.hojd, klocka.laget.riktning) : null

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
    <section
      className="kv"
      id="kvarteret"
      data-skede={klocka?.skede}
      style={
        Object.assign({}, ...Object.entries(f).map(([k, v]) => ({ [`--k-${k}`]: v })), ...slackta.map((b) => slackt(b.slug))) as CSSProperties
      }
    >
      <div className="head">
        <Rubrik>Där det lyser finns ett hem till salu</Rubrik>
        <p>
          Täby Park växer fram på den gamla galoppbanan. Tryck på ett upplyst hus och se vad som finns bakom fönstren.
        </p>
      </div>
      <div className="kvb">
        <div className="kvk">
          <div className="mapw" ref={ram} tabIndex={0} role="group" aria-label={`Karta över ${KARTANS_OMRADE}`}>
            <div className="map">
              <svg className="kartbild" viewBox={RUTA} aria-hidden="true">
                {nara && <use href={`${BAS}/bilder/kvarteret.svg#karta`} />}
              </svg>
              <svg viewBox={RUTA} aria-hidden="true">
                {lysande.map((b) => (
                  <path
                    key={b.slug}
                    d={b.form}
                    className={[b.slug === valt && 'on', harNytt(b.slug) && nya.tanda && 'tands'].filter(Boolean).join(' ') || undefined}
                    onClick={() => setValt(b.slug)}
                  />
                ))}
                {klocka && <polyline className="bana" points={klocka.sol.bana.map((p) => `${p.x},${p.y}`).join(' ')} />}
                {sol && <circle className="sol" cx={sol.x} cy={sol.y} r="11" />}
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
          {/* Tomt tills webbläsaren vet vad klockan är. Höjden är reserverad så att inget hoppar. */}
          <div className="dygn">
            {klocka && (
              <>
                <label>
                  <span>
                    {klocka.vald ? 'Klockan' : 'Just nu, klockan'} <b>{klockslag(klocka.minut)}</b>, {klocka.skede}
                  </span>
                  <Reglage
                    ref={reglage}
                    min={0}
                    max={DYGN - 10}
                    step={10}
                    value={klocka.minut - (klocka.minut % 10)}
                    aria-label="Ljuset i kvarteret vid en annan tid"
                    aria-valuetext={`${klockslag(klocka.minut)}, ${klocka.skede}`}
                    onChange={(e) => klocka.valj(Number(e.target.value))}
                  />
                </label>
                <button type="button" className="spela" onClick={klocka.spela}>
                  <Ikon namn={klocka.spelar ? 'paus' : 'spela'} />
                  {klocka.spelar ? 'Pausa' : 'Spela upp dygnet'}
                </button>
                <button
                  type="button"
                  className="link"
                  disabled={!klocka.vald || klocka.spelar}
                  onClick={() => {
                    klocka.valj(null)
                    reglage.current?.focus() // Knappen försvinner när den har tryckts.
                  }}
                >
                  Visa ljuset just nu
                </button>
                <p>
                  I dag går solen upp ungefär {klockslag(klocka.sol.upp)} och ner {klockslag(klocka.sol.ner)}. Linjen visar ungefär hur
                  solen rör sig. Den är en förenkling och ingen ljusstudie.
                </p>
              </>
            )}
          </div>
        </div>
        <div className="side">
          {nyaHem.length > 0 && (
            <p className="nytt">
              Nytt sedan du var här:{' '}
              {nyaHem.map((h, i) => (
                <span key={h.slug}>
                  {i > 0 && ', '}
                  <Link href={`/hem/${h.slug}`}>{namn(h)}</Link>
                </span>
              ))}
            </p>
          )}
          <div aria-live="polite">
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
          </div>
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
      {lysande.length > 0 && (
        <details className="utanf">
          <summary>Visa husen som en lista</summary>
          <ul>
            {lysande.flatMap((b) =>
              b.hem.map((h) => (
                <li key={h.slug}>
                  <Mini hem={h} />
                </li>
              )),
            )}
          </ul>
        </details>
      )}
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
