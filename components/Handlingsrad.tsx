'use client'
import { useEffect, useState } from 'react'
import { STATUS, pris } from '@/lib/format.ts'
import { knappForHem } from '@/lib/mejl.ts'
import type { HemKort, Visning } from '@/lib/typer.ts'
import { MejlKnapp } from './Knappar'

/** Pris och bokning längst ned på mobilen, tills besökaren har nått rutan med samma sak. */
export function Handlingsrad({ hem, visningar }: { hem: HemKort; visningar: Visning[] }) {
  const [dold, setDold] = useState(false)

  useEffect(() => {
    const box = document.querySelector('.box')
    if (!box) return
    // Rutan räknas som nådd även när den ligger ovanför skärmen.
    const syns = new IntersectionObserver(([x]) => x && setDold(x.isIntersecting || x.boundingClientRect.top < 0))
    syns.observe(box)
    return () => syns.disconnect()
  }, [])

  return (
    <div className="handling" role="region" aria-label="Pris och bokning" data-dold={dold || undefined}>
      <p>
        <b>{pris(hem)}</b>
        {STATUS[hem.status]}
      </p>
      <MejlKnapp sort="hem" hem={hem} visningar={visningar}>
        {knappForHem(hem, visningar)}
      </MejlKnapp>
    </div>
  )
}
