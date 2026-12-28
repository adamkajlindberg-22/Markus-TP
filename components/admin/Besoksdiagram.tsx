'use client'
import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { heltal } from '@/lib/format.ts'
import { jamntTak } from '@/lib/stapel.ts'
import { dagtext, kortdag } from '@/lib/tid.ts'

const besok = (n: number) => `${heltal(n)} besök`

/** En stapel per dag. Peka, dra eller använd piltangenterna för att läsa av en dag. */
export function Besoksdiagram({ dagar }: { dagar: { dag: string; antal: number }[] }) {
  const sista = dagar.length - 1
  const [vald, setVald] = useState(sista)
  const tak = jamntTak(Math.max(...dagar.map((d) => d.antal)))
  const dag = dagar[vald]!
  const flytta = (till: number) => setVald(Math.min(sista, Math.max(0, till)))

  function tangent(e: KeyboardEvent) {
    const till = { ArrowLeft: vald - 1, ArrowDown: vald - 1, ArrowRight: vald + 1, ArrowUp: vald + 1, Home: 0, End: sista }[e.key]
    if (till === undefined) return
    e.preventDefault()
    flytta(till)
  }

  function peka(e: PointerEvent<HTMLDivElement>) {
    const { left, width } = e.currentTarget.getBoundingClientRect()
    flytta(Math.floor(((e.clientX - left) / width) * dagar.length))
  }

  return (
    <div className="diagram">
      <p className="avlast">
        <b>{besok(dag.antal)}</b> {dagtext(dag.dag)}
      </p>
      <div className="yta">
        {[tak, tak / 2, 0].map((n) => (
          <span key={n} className="linje" style={{ bottom: `${(n / tak) * 100}%` }}>
            {heltal(n)}
          </span>
        ))}
        <div
          className="staplar"
          role="slider"
          tabIndex={0}
          aria-label="Dag"
          aria-valuemin={1}
          aria-valuemax={dagar.length}
          aria-valuenow={vald + 1}
          aria-valuetext={`${dagtext(dag.dag)}, ${besok(dag.antal)}`}
          onKeyDown={tangent}
          onPointerDown={peka}
          onPointerMove={peka}
        >
          {dagar.map((d, i) => (
            <span key={d.dag} className={i === vald ? 'on' : undefined}>
              <i style={{ height: `${(d.antal / tak) * 100}%` }} />
            </span>
          ))}
        </div>
      </div>
      <p className="skala" aria-hidden="true">
        <span>{kortdag(dagar[0]!.dag)}</span>
        <span>{kortdag(dagar[sista]!.dag)}</span>
      </p>
    </div>
  )
}
