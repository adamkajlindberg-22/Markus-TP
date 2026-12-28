'use client'
import { useState, type CSSProperties } from 'react'
import { decimal, kr } from '@/lib/format.ts'
import { HOGRE_RANTA, MINSTA_INSATS, VANLIG_INSATS, VANLIG_RANTA, delarna, kalkylnot, rakna } from '@/lib/kalkyl.ts'
import { Belopp } from './Belopp'
import { Reglage } from './Reglage'

type Props = { pris: number | null; avgift: number | null; drift: number | null; hyrkop: boolean }

export function Kalkyl({ pris, avgift, drift, hyrkop }: Props) {
  const [eget, setEget] = useState(pris)
  const [insats, setInsats] = useState(VANLIG_INSATS)
  const [ranta, setRanta] = useState(VANLIG_RANTA)
  const underlag = { pris: eget, insats, avgift, driftPerAr: drift }
  const k = rakna({ ...underlag, ranta })
  const dyrare = rakna({ ...underlag, ranta: ranta + HOGRE_RANTA })
  const insatstext = `${insats} %${k ? `, ${kr(k.insatsKr)}` : ''}`
  const procent = (tal: number) => `${decimal(Number(tal.toFixed(1)))} %`

  return (
    <section className="blk">
      <h2>Vad kostar det att bo här?</h2>
      <form className="calc" onSubmit={(e) => e.preventDefault()}>
        <div className="stall">
          <Belopp etikett={`Pris${pris === null ? ' (annonsen saknar pris, fyll i själv)' : ''}`} varde={eget} satt={setEget} />
          <label className="fld">
            <span>
              Kontantinsats <b aria-hidden="true">{insatstext}</b>
            </span>
            <Reglage aria-valuetext={insatstext} min={MINSTA_INSATS} max={100} step={5} value={insats} onChange={(e) => setInsats(Number(e.target.value))} />
          </label>
          <label className="fld">
            <span>
              Ränta <b aria-hidden="true">{procent(ranta)}</b>
            </span>
            <Reglage aria-valuetext={procent(ranta)} min={1} max={7} step={0.1} value={ranta} onChange={(e) => setRanta(Number(e.target.value))} />
          </label>
          <p className="krav">
            {!k
              ? 'Amorteringen räknas ut när du har fyllt i ett pris.'
              : k.amorteringssats
                ? `Du behöver amortera ${k.amorteringssats} % av lånet per år.`
                : 'Inget krav vid den här insatsen. Du väljer själv om du vill amortera.'}
          </p>
        </div>
        <div className="res" aria-live="polite">
          {k && dyrare ? (
            <>
              <b>
                {kr(k.total)} <span>per månad</span>
              </b>
              <ul className="delar">
                {delarna(k).map((d) => (
                  <li key={d.namn} style={{ '--andel': d.andel } as CSSProperties}>
                    <span>{d.namn}</span> <span>{kr(d.kr)}</span>
                  </li>
                ))}
              </ul>
              <p className="hogre">
                Med {procent(ranta + HOGRE_RANTA)} i ränta blir det <b>{kr(dyrare.total)}</b>.
              </p>
            </>
          ) : (
            <p>Fyll i ett pris så ser du vad boendet kan kosta.</p>
          )}
        </div>
        <p className="note">{kalkylnot({ avgift, drift, hyrkop })}</p>
      </form>
    </section>
  )
}
