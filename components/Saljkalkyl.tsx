'use client'
import { useState } from 'react'
import { kr } from '@/lib/format.ts'
import { BOKA_VARDERING } from '@/lib/kontakt.ts'
import { SKATTEVERKET, raknaForsaljning } from '@/lib/saljkalkyl.ts'
import { Belopp } from './Belopp'

const TOMT = { pris: null, kopt: null, forbattringar: null, kostnader: null, lan: null } as Record<'pris' | 'kopt' | 'forbattringar' | 'kostnader' | 'lan', number | null>

/** Räknar ut vad säljaren har kvar. Inget är ifyllt, eftersom sidan inte vet vad hemmet är värt eller vad arvodet blir. */
export function Saljkalkyl() {
  const [u, setU] = useState(TOMT)
  const k = raknaForsaljning(u)
  const falt = (namn: keyof typeof TOMT, etikett: string, hjalp?: string) => (
    <Belopp etikett={etikett} hjalp={hjalp} varde={u[namn]} satt={(kr) => setU((nu) => ({ ...nu, [namn]: kr }))} />
  )
  const rad = (namn: string, belopp: number | null, dras = false) => (
    <div>
      <dt>{namn}</dt>
      <dd>{belopp === null ? <span className="tom">Inte ifyllt</span> : `${dras && belopp ? '−\u00a0' : ''}${kr(belopp)}`}</dd>
    </div>
  )
  return (
    <section className="sec saljkalkyl" id="rakna">
      <div className="head">
        <h2>Vad blir kvar när du har sålt?</h2>
        <p>Fyll i det du vet. Siffrorna stannar i din webbläsare och skickas inte till någon.</p>
      </div>
      <form className="calc" onSubmit={(e) => e.preventDefault()}>
        <div className="stall">
          {falt('pris', 'Vad du tror att hemmet säljs för')}
          {falt('kopt', 'Vad du köpte för')}
          {falt('lan', 'Lån som ska lösas')}
          {falt('kostnader', 'Arvode och andra säljkostnader', 'Fråga Markus om arvodet när ni ses.')}
          {falt('forbattringar', 'Förbättringar du har betalat', 'Till exempel ett kök som blev bättre än när du köpte.')}
        </div>
        <div className="res">
          <p className="svar" aria-live="polite">
            {k ? (
              <>
                <b>{kr(Math.abs(k.kvar))}</b>
                <span>{k.kvar < 0 ? 'saknas för att lösa lånet' : 'blir kvar till dig'}</span>
              </>
            ) : (
              'Fyll i vad du tror att hemmet säljs för och vad du köpte det för, så ser du vad som blir kvar.'
            )}
          </p>
          <dl className="rakning">
            {rad('Försäljningspris', u.pris)}
            {rad('Lån som löses', u.lan, true)}
            {rad('Arvode och andra kostnader', u.kostnader, true)}
            {rad(k && k.vinst > 0 ? `Skatt på vinsten, som är ${kr(k.vinst)}` : 'Skatt på vinsten', k && k.skatt, true)}
          </dl>
          <p className="fraga">Osäker på priset? Värderingen är kostnadsfri.</p>
          <a className="btn sky" target="_blank" rel="noopener" href={BOKA_VARDERING}>
            Boka värdering
          </a>
        </div>
        <p className="note">
          Räkneexempel för en bostad du själv har bott i. Skatten är 22 procent av vinsten, enligt{' '}
          <a href={SKATTEVERKET} target="_blank" rel="noopener">
            Skatteverket
          </a>
          . Tomma fält räknas som noll. Reparationer och underhåll får du bara räkna med för försäljningsåret och de fem åren före.
          Uppskov, kapitaltillskott och avdrag vid förlust ingår inte.
        </p>
      </form>
    </section>
  )
}
