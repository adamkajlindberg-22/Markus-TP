'use client'
import Link from 'next/link'
import { useCallback, useEffect, useRef, type PointerEvent, type RefObject } from 'react'
import { namn, pris, undertext } from '@/lib/format.ts'
import { angra, borjaOm, svep } from '@/lib/minne.ts'
import { MINST_GILLADE, rangordna, smak } from '@/lib/smak.ts'
import type { HemKort } from '@/lib/typer.ts'
import { Foto } from './Foto'
import { Ikon } from './Ikon'
import { MejlKnapp } from './Knappar'
import { Mini } from './Kort'
import { andra, useKlar, useMinne } from './minnet'
import { lugnt } from './rorelse'
import { useSajt } from './Sajt'
import { Smaklista } from './Smaklista'

/** Så långt kortet ska dras, i pixlar, för att räknas som ett svep. */
const GRANS = 90

export function Svep() {
  const { hem, valj } = useSajt()
  const minne = useMinne()
  const klar = useKlar()
  const overst = useRef<HTMLDivElement>(null)
  const slutrubrik = useRef<HTMLHeadingElement>(null)
  const pagar = useRef(false)

  const kvar = hem.filter((h) => !minne.liked.includes(h.slug) && !minne.nope.includes(h.slug))
  const gillade = valj(minne.liked)
  const minSmak = smak(gillade, valj(minne.nope))

  const svepa = useCallback((d: 'y' | 'n') => {
    const kort = overst.current
    const slug = kort?.dataset.slug
    if (!kort || !slug || pagar.current) return
    pagar.current = true
    kort.classList.remove('drag')
    kort.style.transform = d === 'y' ? 'translateX(130%) rotate(18deg)' : 'translateX(-130%) rotate(-18deg)'
    kort.style.opacity = '0'
    setTimeout(
      () => {
        pagar.current = false
        andra((m) => svep(m, slug, d))
        // Efter sista kortet försvinner knapparna, så läsaren leds till resultatet.
        requestAnimationFrame(() => slutrubrik.current?.focus())
      },
      lugnt() ? 0 : 260,
    )
  }, [])

  const backa = () => {
    if (!pagar.current) andra(angra)
  }

  useEffect(() => {
    const tangent = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return
      if (e.key === 'ArrowRight') svepa('y')
      else if (e.key === 'ArrowLeft') svepa('n')
      else if (e.key === 'Backspace') backa()
      else return
      e.preventDefault()
    }
    addEventListener('keydown', tangent)
    return () => removeEventListener('keydown', tangent)
  }, [svepa])

  if (klar && !kvar.length) {
    const favoriter = rangordna(gillade, minSmak)
    return (
      <div className="sv">
        <div className="done">
          <h1 ref={slutrubrik} tabIndex={-1}>
            Du har sett alla hem
          </h1>
          {favoriter.length ? (
            <>
              <p style={{ margin: '14px 0 26px' }}>
                Här är hemmen du gillade, med det som liknar din smak mest först.
              </p>
              <Smaklista smak={minSmak} />
              <ul className="taste" style={{ margin: '26px 0' }}>
                {favoriter.map(({ hem: h, varfor }) => (
                  <li key={h.slug}>
                    <Mini hem={h} />
                    {varfor.length > 0 && (
                      <p style={{ fontSize: 15, marginTop: 6 }}>Passar: {varfor.join(', ')}</p>
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p style={{ margin: '14px 0 26px' }}>
              Inget fastnade den här gången. Berätta vad du saknar, så letar Markus bland hemmen som inte annonseras.
            </p>
          )}
          <div className="row">
            <MejlKnapp sort="wish">{favoriter.length ? 'Skicka din smak till Markus' : 'Beskriv vad du söker'}</MejlKnapp>
            <button type="button" className="btn line" onClick={() => andra(borjaOm)}>
              Svep om från början
            </button>
          </div>
        </div>
      </div>
    )
  }

  const nu = kvar[0]
  return (
    <div className="sv">
      <div className="in">
        <h1>Gillar du det här hemmet?</h1>
        <p className="keys">
          Dra kortet, använd knapparna eller tryck på piltangenterna. Hem du gillar sparas.
        </p>
        <p style={{ display: 'block' }}>
          {hem.length - kvar.length} av {hem.length} hem
        </p>
      </div>
      <div style={{ visibility: klar ? undefined : 'hidden' }}>
        <p className="sr" aria-live="polite">
          {klar && nu && `${namn(nu)}, ${undertext(nu)}, ${pris(nu)}`}
        </p>
        <div className="deck">
          {kvar.slice(0, 3).map((h, i) => (
            <Svepkort key={h.slug} hem={h} plats={i} overst={overst} svepa={svepa} />
          ))}
        </div>
        <div className="ctl">
          <button type="button" aria-label="Inte för mig" onClick={() => svepa('n')}>
            <Ikon namn="x" />
          </button>
          <button type="button" aria-label="Ångra senaste svepet" disabled={!minne.log.length} onClick={backa}>
            <Ikon namn="undo" />
          </button>
          {nu && (
            <Link href={`/hem/${nu.slug}`} aria-label={`Läs mer om ${namn(nu)}`}>
              <Ikon namn="info" />
            </Link>
          )}
          <button type="button" className="yes" aria-label="Gillar" onClick={() => svepa('y')}>
            <Ikon namn="heart" />
          </button>
        </div>
      </div>
      {minSmak && minSmak.antal >= MINST_GILLADE && minSmak.drag.length ? (
        <Smaklista smak={minSmak} />
      ) : (
        <div className="taste">
          <h2>Din smak</h2>
          <p>
            {gillade.length
              ? 'Gilla några hem till så visar vi vad de har gemensamt.'
              : 'Gilla minst tre hem så visar vi vad de har gemensamt.'}
          </p>
        </div>
      )}
    </div>
  )
}

type KortProps = {
  hem: HemKort
  /** 0 är överst i högen. */
  plats: number
  overst: RefObject<HTMLDivElement | null>
  svepa: (d: 'y' | 'n') => void
}

/** Rörelsen skrivs direkt till kortet, utan omritning, så att det följer fingret mjukt. */
function Svepkort({ hem, plats, overst, svepa }: KortProps) {
  const drag = useRef<{ x: number; y: number; dx: number } | null>(null)
  const markera = (kort: HTMLElement, dx: number) => {
    kort.querySelector<HTMLElement>('.y')!.style.opacity = String(Math.max(0, Math.min(1, dx / GRANS)))
    kort.querySelector<HTMLElement>('.n')!.style.opacity = String(Math.max(0, Math.min(1, -dx / GRANS)))
  }
  const slapp = (e: PointerEvent<HTMLDivElement>) => {
    const dx = e.type === 'pointercancel' ? 0 : (drag.current?.dx ?? 0)
    if (!drag.current) return
    drag.current = null
    if (Math.abs(dx) > GRANS) return svepa(dx > 0 ? 'y' : 'n')
    e.currentTarget.classList.remove('drag')
    e.currentTarget.style.transform = ''
    markera(e.currentTarget, 0)
  }

  return (
    <div
      ref={plats === 0 ? overst : undefined}
      className="sw"
      data-slug={hem.slug}
      aria-hidden={plats > 0 || undefined}
      style={{ zIndex: 9 - plats, transform: plats ? `translateY(${plats * 12}px) scale(${1 - plats * 0.045})` : undefined }}
      onPointerDown={(e) => {
        if (e.button || plats) return
        drag.current = { x: e.clientX, y: e.clientY, dx: 0 }
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.classList.add('drag')
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        d.dx = e.clientX - d.x
        e.currentTarget.style.transform = `translate(${d.dx}px, ${(e.clientY - d.y) * 0.15}px) rotate(${d.dx / 18}deg)`
        markera(e.currentTarget, d.dx)
      }}
      onPointerUp={slapp}
      onPointerCancel={slapp}
    >
      <span className="st y" aria-hidden="true">
        Gillar
      </span>
      <span className="st n" aria-hidden="true">
        Inte för mig
      </span>
      <Foto bild={hem.bild} sizes="(max-width: 1080px) 100vw, 860px" direkt />
      <div className="tx">
        <h2>{hem.titel}</h2>
        <p>{undertext(hem)}</p>
        <p>
          <b>{pris(hem)}</b>
        </p>
      </div>
    </div>
  )
}
