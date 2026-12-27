'use client'
import { useSearchParams } from 'next/navigation'
import { useEffect, useLayoutEffect, useState } from 'react'
import { SORTERING, TOMT, aktivt, filtrera, franUrl, gomdaUtanPris, omraden, tillUrl, type Filter } from '@/lib/filter.ts'
import { STATUS } from '@/lib/format.ts'
import { sparaSokning } from '@/lib/minne.ts'
import { MejlKnapp } from './Knappar'
import { Rutnat } from './Kort'
import { listplats } from './listplats'
import { andra } from './minnet'
import { useSajt } from './Sajt'

type Val = readonly (readonly [string, string])[]

const RUM: Val = [['', 'Alla'], ['1', '1 rum'], ['2', '2 rum'], ['3', '3 rum'], ['4', '4 rum eller fler']]
const YTA: Val = [['', 'Alla'], ['35', '35 m²'], ['50', '50 m²'], ['70', '70 m²'], ['100', '100 m²']]
const PRIS: Val = [['', 'Alla'], ['2000000', '2 miljoner'], ['4000000', '4 miljoner'], ['5000000', '5 miljoner'], ['9000000', '9 miljoner']]
const ORDNING: Val = [['', 'Markus urval'], ...Object.entries(SORTERING).map(([k, v]) => [k, v.text] as const)]
const FLIKAR: Val = [['', 'Alla'], ...Object.entries(STATUS)]

export function Hemlista() {
  const { hem, visa } = useSajt()
  const adress = useSearchParams()
  const [filter, setFilter] = useState(() => franUrl(adress))
  const traffar = filtrera(hem, filter)
  const harFilter = aktivt(filter)

  function satt(nytt: Filter) {
    setFilter(nytt)
    const fraga = tillUrl(nytt)
    try {
      history.replaceState(null, '', fraga ? `/hem?${fraga}` : '/hem')
    } catch {
      // Safari tillåter ett begränsat antal ändringar i minuten. Listan stämmer ändå.
    }
  }

  // En länk eller bakåtknappen kan byta adress medan listan visas. Egna ändringar hinner ibland
  // komma fram i efterhand, och då gäller det som redan står i adressfältet.
  useEffect(() => {
    if (new URLSearchParams(location.search).toString() !== adress.toString()) return
    const nytt = franUrl(adress)
    setFilter((nu) => (tillUrl(nu) === tillUrl(nytt) ? nu : nytt))
  }, [adress])

  useLayoutEffect(() => {
    if (listplats.atervand) scrollTo({ top: listplats.y, behavior: 'instant' })
    listplats.atervand = false
  }, [])

  const val = (k: keyof Filter, etikett: string, alternativ: Val) => {
    // Adressen kan innehålla ett värde som inte finns i listan, till exempel från en delad länk.
    const okand = filter[k] && !alternativ.some(([v]) => v === filter[k])
    return (
      <label className="fld">
        <span>{etikett}</span>
        <select value={filter[k]} onChange={(e) => satt({ ...filter, [k]: e.target.value })}>
          {alternativ.map(([v, text]) => (
            <option key={v} value={v}>
              {text}
            </option>
          ))}
          {okand && <option value={filter[k]}>{filter[k]}</option>}
        </select>
      </label>
    )
  }

  const rensa = () => satt({ ...TOMT, s: filter.s })

  return (
    <>
      <div className="seg" role="group" aria-label="Status">
        {FLIKAR.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={filter.st === v} onClick={() => satt({ ...filter, st: v })}>
            {text} ({hem.filter((h) => !v || h.status === v).length})
          </button>
        ))}
      </div>
      <form className="filt" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="fld">
          <span>Sök adress eller område</span>
          <input
            type="search"
            autoComplete="off"
            maxLength={80}
            value={filter.q}
            onChange={(e) => satt({ ...filter, q: e.target.value })}
          />
        </label>
        {val('a', 'Område', [['', 'Alla'], ...omraden(hem).map((a) => [a, a] as const)])}
        {val('r', 'Rum', RUM)}
        {val('m', 'Minsta yta', YTA)}
        {val('p', 'Högsta pris', PRIS)}
        {val('s', 'Sortera', ORDNING)}
      </form>
      <div className="meta">
        <span id="hits" aria-live="polite">
          {traffar.length} hem
          {gomdaUtanPris(hem, filter) && '. Hem utan angivet pris visas inte när du filtrerar på pris.'}
        </span>
        {harFilter && (
          <span className="row">
            <button type="button" className="link" onClick={rensa}>
              Rensa filter
            </button>
            <button
              type="button"
              className="link"
              onClick={() => {
                andra((m) => sparaSokning(m, filter))
                visa('Sökningen finns i Mitt konto')
              }}
            >
              Spara sökningen
            </button>
          </span>
        )}
      </div>
      {traffar.length ? (
        <div
          onClickCapture={() => {
            listplats.adress = location.pathname + location.search
            listplats.y = scrollY
          }}
        >
          <Rutnat hem={traffar} niva={2} direkt={2} />
        </div>
      ) : (
        <div className="empty">
          <h2>Inget hem passar just nu</h2>
          <p>Ta bort ett filter, eller låt Markus leta åt dig. Han har även hem som inte annonseras.</p>
          <div className="row">
            <button type="button" className="btn" onClick={rensa}>
              Rensa filter
            </button>
            <MejlKnapp sort="wish" linje>
              Beskriv vad du söker
            </MejlKnapp>
          </div>
        </div>
      )}
    </>
  )
}
