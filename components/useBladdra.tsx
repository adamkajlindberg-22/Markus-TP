'use client'
import { useEffect, useRef, useState } from 'react'
import { Ikon } from './Ikon'
import { lugnt } from './rorelse'

/** Mellanrummet i raden, samma som i globals.css. */
const MELLAN = 10

/** En rad som rullar i sidled ett steg i taget, med pilar, tangentbord och fingrar. */
export function useBladdra(mellan = MELLAN) {
  const ram = useRef<HTMLDivElement>(null)
  const [vid, setVid] = useState({ borjan: true, slutet: false, nr: 0 })

  useEffect(() => {
    const r = ram.current
    if (!r) return
    const kolla = () => {
      const borjan = r.scrollLeft < 5
      const slutet = r.scrollLeft + r.clientWidth > r.scrollWidth - 5
      const nr = Math.round(r.scrollLeft / ((r.firstElementChild as HTMLElement).offsetWidth + mellan))
      setVid((nu) => (nu.borjan === borjan && nu.slutet === slutet && nu.nr === nr ? nu : { borjan, slutet, nr }))
    }
    const storlek = new ResizeObserver(kolla)
    storlek.observe(r)
    r.addEventListener('scroll', kolla, { passive: true })
    return () => {
      storlek.disconnect()
      r.removeEventListener('scroll', kolla)
    }
  }, [mellan])

  const till = (nr: number, direkt = false) => {
    const r = ram.current
    r?.scrollTo({ left: nr * ((r.firstElementChild as HTMLElement).offsetWidth + mellan), behavior: direkt || lugnt() ? 'instant' : 'smooth' })
  }

  const steg = (d: 1 | -1) => {
    const r = ram.current
    const forsta = r?.firstElementChild as HTMLElement | null
    if (r && forsta) r.scrollBy({ left: d * (forsta.offsetWidth + mellan), behavior: lugnt() ? 'instant' : 'smooth' })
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
      onKeyDown: (e: { key: string; preventDefault: () => void }) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
        e.preventDefault()
        steg(e.key === 'ArrowRight' ? 1 : -1)
      },
    },
  }
}
