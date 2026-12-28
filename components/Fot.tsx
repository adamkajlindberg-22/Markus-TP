import Link from 'next/link'
import { datum } from '@/lib/format.ts'
import { MAKLARRINGEN, MEJL, TELEFON, TELEFONLANK } from '@/lib/kontakt.ts'

export function Fot({ kontrollerad }: { kontrollerad: string | null }) {
  return (
    <footer className="foot">
      <div>
        <h2>Markus Lindhé</h2>
        <p>Fastighetsmäklare, Mäklarringen Täby</p>
      </div>
      <ul>
        <li>
          <a href={TELEFONLANK}>{TELEFON}</a>
        </li>
        <li>
          <a href={`mailto:${MEJL}`}>{MEJL}</a>
        </li>
        <li>
          <Link href="/salja">Sälja med Markus</Link>
        </li>
      </ul>
      <ul>
        <li>
          <Link href="/om">Om Markus</Link>
        </li>
        <li>
          <a href={MAKLARRINGEN} target="_blank" rel="noopener">
            Markus hos Mäklarringen
          </a>
        </li>
        <li>
          <Link href="/integritet">Så hanteras dina uppgifter</Link>
        </li>
      </ul>
      <small>
        Objekt och bilder kommer från Mäklarringen och Markus Lindhé.{kontrollerad && ` Uppgifterna från Mäklarringen kontrollerades ${datum(kontrollerad)}.`} Pris
        och tillgänglighet kan ha ändrats, så se alltid originalannonsen.
      </small>
    </footer>
  )
}
