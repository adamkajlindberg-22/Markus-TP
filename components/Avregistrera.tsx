'use client'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { TELEFON, TELEFONLANK } from '@/lib/kontakt.ts'
import { hamtaKontot } from './minnet'

type Lage = 'pagar' | 'klart' | 'okand' | 'fel'

/** Klicket i mejlet räcker. Sidan stänger av mejlen direkt när den öppnas. */
export function Avregistrera({ nyckel }: { nyckel: string }) {
  const [lage, setLage] = useState<Lage>('pagar')
  const borjat = useRef(false)
  const adress = `/api/avregistrera?n=${encodeURIComponent(nyckel)}`

  const stangAv = useCallback(async () => {
    setLage('pagar')
    try {
      const { ok, status } = await fetch(adress, { method: 'POST' })
      setLage(ok ? 'klart' : status === 404 ? 'okand' : 'fel')
      if (ok) hamtaKontot() // Är samma person inloggad här ska Mitt konto visa att mejlen är av.
    } catch {
      setLage('fel')
    }
  }, [adress])
  useEffect(() => {
    if (borjat.current) return
    borjat.current = true
    void stangAv()
  }, [stangAv])

  return (
    <div className="pg">
      <h1 aria-live="polite">
        {lage === 'klart'
          ? 'Du får inga fler mejl om nya hem'
          : lage === 'okand'
            ? 'Länken fungerar inte'
            : lage === 'fel'
              ? 'Mejlen är inte avstängda än'
              : 'Stänger av mejlen'}
      </h1>
      {lage === 'klart' && (
        <p>
          Ditt konto och det du har sparat finns kvar. Ändrar du dig slår du på mejlen igen under <Link href="/konto">Mitt konto</Link>.
        </p>
      )}
      {lage === 'okand' && (
        <p>
          Kontrollera att hela länken från mejlet kom med. Du kan också stänga av mejlen under <Link href="/konto">Mitt konto</Link>, eller
          ringa <a href={TELEFONLANK}>{TELEFON}</a>.
        </p>
      )}
      {lage === 'fel' && (
        <>
          <p>Det gick inte att nå sidan just nu. Försök igen om en stund.</p>
          <button type="button" className="btn" onClick={stangAv}>
            Försök igen
          </button>
        </>
      )}
      <noscript>
        <form method="post" action={adress}>
          <button className="btn">Sluta få mejl om nya hem</button>
        </form>
      </noscript>
    </div>
  )
}
