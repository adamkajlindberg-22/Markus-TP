'use client'
import { TELEFON, TELEFONLANK } from '@/lib/kontakt.ts'

export default function Fel({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="pg">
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
    </div>
  )
}
