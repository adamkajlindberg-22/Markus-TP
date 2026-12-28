'use client'
import { useRef } from 'react'
import { angra, borjaOm, svep } from '@/lib/minne.ts'
import { MINST_GILLADE, rangordna, smak } from '@/lib/smak.ts'
import { MejlKnapp } from './Knappar'
import { Mini } from './Kort'
import { andra, useKlar, useMinne } from './minnet'
import { Rumsknapp } from './Rumsknapp'
import { useSajt } from './Sajt'
import { Smaklista } from './Smaklista'
import { Svephog } from './Svephog'

export function Svep() {
  const { hem, valj } = useSajt()
  const minne = useMinne()
  const klar = useKlar()
  const slutrubrik = useRef<HTMLHeadingElement>(null)

  const kvar = hem.filter((h) => !minne.liked.includes(h.slug) && !minne.nope.includes(h.slug))
  const gillade = valj(minne.liked)
  const minSmak = smak(gillade, valj(minne.nope))

  const svepa = (slug: string, d: 'y' | 'n') => {
    andra((m) => svep(m, slug, d))
    // Efter sista kortet försvinner knapparna, så läsaren leds till resultatet.
    requestAnimationFrame(() => slutrubrik.current?.focus())
  }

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
              Inget fastnade den här gången. Berätta vad du saknar, så hör Markus av sig när något passar.
            </p>
          )}
          <div className="row">
            <MejlKnapp sort="wish">{favoriter.length ? 'Skicka din smak till Markus' : 'Beskriv vad du söker'}</MejlKnapp>
            <button type="button" className="btn line" onClick={() => andra(borjaOm)}>
              Svep om från början
            </button>
            <Rumsknapp linje>Svep tillsammans med någon</Rumsknapp>
          </div>
        </div>
      </div>
    )
  }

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
        <Svephog andel={hem.length ? 1 - kvar.length / hem.length : 0} kvar={kvar} svep={svepa} angra={klar && minne.log.length ? () => andra(angra) : null} />
      </div>
      <div className="bredvid">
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
        <div className="ihop">
          <h2>Ska ni bo ihop?</h2>
          <p>Skicka en länk och svep var för sig. Ni ser vilka hem ni båda gillar, men aldrig varandras nej.</p>
          <Rumsknapp linje>Svep tillsammans med någon</Rumsknapp>
        </div>
      </div>
    </div>
  )
}

