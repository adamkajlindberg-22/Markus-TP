'use client'
import { useState } from 'react'
import { decimal, heltal, kr } from '@/lib/format.ts'
import { MINSTA_INSATS, VANLIG_INSATS, VANLIG_RANTA, kalkylnot, rakna } from '@/lib/kalkyl.ts'

type Props = { pris: number | null; avgift: number | null; drift: number | null; hyrkop: boolean }

export function Kalkyl({ pris, avgift, drift, hyrkop }: Props) {
  const [eget, setEget] = useState(pris)
  const [insats, setInsats] = useState(VANLIG_INSATS)
  const [ranta, setRanta] = useState(VANLIG_RANTA)
  const k = rakna({ pris: eget, insats, ranta, avgift, driftPerAr: drift })
  const insatstext = `${insats} %${k ? `, ${kr(k.insatsKr)}` : ''}`
  const rantetext = `${decimal(ranta.toFixed(1))} %`

  return (
    <section className="blk">
      <h2>Vad kostar det att bo här?</h2>
      <form className="calc" onSubmit={(e) => e.preventDefault()}>
        <label className="fld">
          <span>Pris{pris === null && ' (annonsen saknar pris, fyll i själv)'}</span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={eget === null ? '' : heltal(eget)}
            onChange={(e) => setEget(Number(e.target.value.replace(/\D/g, '').slice(0, 9)) || null)}
          />
        </label>
        <label className="fld">
          <span>
            Kontantinsats <b aria-hidden="true">{insatstext}</b>
          </span>
          <input
            type="range"
            aria-valuetext={insatstext}
            min={MINSTA_INSATS}
            max={100}
            step={5}
            value={insats}
            onChange={(e) => setInsats(Number(e.target.value))}
          />
        </label>
        <label className="fld">
          <span>
            Ränta <b aria-hidden="true">{rantetext}</b>
          </span>
          <input
            type="range"
            aria-valuetext={rantetext}
            min={1}
            max={7}
            step={0.1}
            value={ranta}
            onChange={(e) => setRanta(Number(e.target.value))}
          />
        </label>
        <div className="fld">
          <span>Amortering</span>
          <p style={{ color: 'var(--ink)' }}>
            {!k
              ? 'Räknas ut när du har fyllt i ett pris'
              : k.amorteringssats
                ? `${k.amorteringssats} % per år, ${kr(k.amortering)} per månad`
                : 'Inget krav vid den här insatsen'}
          </p>
        </div>
        <div className="res" aria-live="polite">
          {k ? (
            <>
              <b>{kr(k.total)} per månad</b>
              <p>
                {[
                  `Ränta ${kr(k.ranta)}`,
                  `amortering ${kr(k.amortering)}`,
                  k.avgift > 0 && `avgift ${kr(k.avgift)}`,
                  k.drift > 0 && `drift ${kr(k.drift)}`,
                ]
                  .filter(Boolean)
                  .join(', ')}
                .
              </p>
            </>
          ) : (
            <p>Fyll i ett pris så ser du vad boendet kan kosta.</p>
          )}
        </div>
        <p className="note" style={{ gridColumn: '1 / -1' }}>
          {kalkylnot({ avgift, drift, hyrkop })}
        </p>
      </form>
    </section>
  )
}
