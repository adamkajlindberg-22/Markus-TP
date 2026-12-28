'use client'
import { useEffect } from 'react'
import { rapportera } from '@/components/rapportera'
import { TELEFON, TELEFONLANK } from '@/lib/kontakt.ts'
import './globals.css'

/** Visas om till och med sidhuvudet misslyckas, till exempel när databasen aldrig har svarat. */
export default function StortFel({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => rapportera(error), [error])
  return (
    <html lang="sv">
      <body>
        <title>Sidan gick inte att visa | Markus Lindhé</title>
        <main className="pg">
          <h1>Sidan gick inte att visa</h1>
          <p>Något gick fel hos oss. Försök igen om en stund, eller ring Markus om det är bråttom.</p>
          <div className="row">
            <button type="button" className="btn" onClick={() => retry()}>
              Försök igen
            </button>
            <a className="btn line" href={TELEFONLANK}>
              Ring {TELEFON}
            </a>
          </div>
        </main>
      </body>
    </html>
  )
}
