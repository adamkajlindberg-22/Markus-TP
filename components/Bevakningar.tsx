'use client'
import Link from 'next/link'
import { useState } from 'react'
import type { Bevakningsval } from '@/lib/bevakning-sql.ts'
import { beskriv, type Filter } from '@/lib/filter.ts'
import { MINST_GILLADE } from '@/lib/smak.ts'
import { bevaka, useKonto, useMinne } from './minnet'
import { useSajt } from './Sajt'

/** Mejl när ett nytt hem passar. Allt är avstängt tills besökaren själv slår på det. */
export function Bevakningar() {
  const { valj, visa } = useSajt()
  const { searches, liked } = useMinne()
  const konto = useKonto()
  const [andrar, setAndrar] = useState(false)
  const inne = konto && !konto.utgangen

  async function satt(val: Bevakningsval) {
    if (andrar) return
    setAndrar(true)
    const svar = await bevaka(val)
    setAndrar(false)
    visa(
      svar === 'utloggad'
        ? 'Du har loggats ut. Logga in igen för att ändra.'
        : svar === 'fel'
          ? 'Det gick inte att ändra. Försök igen om en stund.'
          : svar === 'fullt'
            ? 'Du har redan 100 sparade sökningar. Ta bort en och försök igen.'
            : !val.pa
              ? 'Du får inga fler mejl om det här'
              : konto?.utskick
                ? 'Du får mejl när ett nytt hem passar'
                : 'Sparat. Du får mejl när utskicken är i gång',
    )
  }
  const pa = (f: Filter) => konto?.bevakar.sokningar.some((x) => beskriv(x) === beskriv(f)) ?? false

  return (
    <section aria-labelledby="bevakningar">
      <h2 id="bevakningar" style={{ marginTop: 44 }}>
        Mejl om nya hem
      </h2>
      {inne ? (
        <>
          <p>Välj vad du vill få mejl om. Mejlet kommer en stund efter att Markus har lagt ut hemmet, och du stänger av med ett klick.</p>
          {!konto.utskick && <p className="note">Utskicken är inte i gång än. Ditt val sparas och gäller när de startar.</p>}
          <div className="bevakar">
            <label className="chk">
              <input type="checkbox" checked={konto.bevakar.smak} aria-disabled={andrar || undefined} onChange={(e) => satt({ smak: true, pa: e.target.checked })} />
              Hem som liknar dem jag har gillat
            </label>
            {konto.bevakar.smak && valj(liked).length < MINST_GILLADE && (
              <p className="note">
                Svep och gilla minst tre hem först, så att vi vet vad du tycker om. <Link href="/svep">Börja svepa</Link>
              </p>
            )}
            {searches.map((s) => (
              <label className="chk" key={beskriv(s)}>
                <input type="checkbox" checked={pa(s)} aria-disabled={andrar || undefined} onChange={(e) => satt({ filter: s, pa: e.target.checked })} />
                {beskriv(s)}
              </label>
            ))}
          </div>
        </>
      ) : (
        <p>
          <Link href="/logga-in">Logga in</Link> för att få ett mejl när ett nytt hem stämmer med en sparad sökning eller liknar dem du har gillat.
        </p>
      )}
    </section>
  )
}
