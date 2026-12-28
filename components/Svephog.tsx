'use client'
import Link from 'next/link'
import { useCallback, useEffect, useRef, type PointerEvent, type RefObject } from 'react'
import { namn, pris, undertext } from '@/lib/format.ts'
import type { HemKort } from '@/lib/typer.ts'
import { Foto } from './Foto'
import { Ikon } from './Ikon'
import { lugnt } from './rorelse'

/** Så långt kortet ska dras, i pixlar, för att räknas som ett svep. */
const GRANS = 90

type HogProps = {
  /** Hemmen som inte är svepta än. Det första ligger överst. */
  kvar: HemKort[]
  svep: (slug: string, d: 'y' | 'n') => void
  /** Null när det inte finns något att ångra. */
  angra: (() => void) | null
  /** Hur stor del av hemmen som är svepta, 0 till 1. */
  andel: number
}

/** Högen med kort. Går att dra, styra med piltangenterna och med knapparna. */
export function Svephog({ kvar, svep, angra, andel }: HogProps) {
  const overst = useRef<HTMLDivElement>(null)
  const pagar = useRef(false)
  const senaste = useRef({ svep, angra })
  useEffect(() => {
    senaste.current = { svep, angra }
  })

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
        senaste.current.svep(slug, d)
      },
      lugnt() ? 0 : 260,
    )
  }, [])

  const backa = useCallback(() => {
    if (!pagar.current) senaste.current.angra?.()
  }, [])

  useEffect(() => {
    const tangent = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return
      if (e.target instanceof Element && e.target.closest('input, select, textarea')) return
      if (e.key === 'ArrowRight') svepa('y')
      else if (e.key === 'ArrowLeft') svepa('n')
      else if (e.key === 'Backspace') backa()
      else return
      e.preventDefault()
    }
    addEventListener('keydown', tangent)
    return () => removeEventListener('keydown', tangent)
  }, [svepa, backa])

  const nu = kvar[0]
  return (
    <>
      <p className="sr" aria-live="polite">
        {nu && `${namn(nu)}, ${undertext(nu)}, ${pris(nu)}`}
      </p>
      <div className="deck">
        {/* Banan runt korten fylls medan man sveper. Antalet står också i text. */}
        <svg className="lopp" aria-hidden="true">
          <rect pathLength={100} />
          <rect className="fylld" pathLength={100} strokeDasharray={`${andel ? (andel * 100).toFixed(2) : 0} 100`} />
        </svg>
        {kvar.slice(0, 3).map((h, i) => (
          <Svepkort key={h.slug} hem={h} plats={i} overst={overst} svepa={svepa} />
        ))}
      </div>
      <div className="ctl">
        <button type="button" aria-label="Inte för mig" onClick={() => svepa('n')}>
          <Ikon namn="x" />
        </button>
        <button type="button" aria-label="Ångra senaste svepet" disabled={!angra} onClick={backa}>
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
    </>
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
