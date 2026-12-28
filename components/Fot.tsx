import Link from 'next/link'
import { datum } from '@/lib/format.ts'
import { MAKLARRINGEN, MEJL, TELEFON, TELEFONLANK } from '@/lib/kontakt.ts'

export function Fot({ kontrollerad }: { kontrollerad: string | null }) {
  return (
    <footer className="foot">
      <div className="na">
        <p>Fastighetsmäklare, Mäklarringen Täby</p>
        <a href={TELEFONLANK}>{TELEFON}</a>
        <a href={`mailto:${MEJL}`}>{MEJL}</a>
      </div>
      <ul>
        <li>
          <Link href="/hem">Hem till salu</Link>
        </li>
        <li>
          <Link href="/salja">Sälja med Markus</Link>
        </li>
        <li>
          <Link href="/om">Om Markus</Link>
        </li>
      </ul>
      <ul>
        <li>
          <a href={MAKLARRINGEN} target="_blank" rel="noopener">
            Markus hos Mäklarringen
          </a>
        </li>
        <li>
          <Link href="/integritet">Så hanteras dina uppgifter</Link>
        </li>
      </ul>
      <h2>Markus Lindhé</h2>
      <small>
        Objekt och bilder kommer från Mäklarringen och Markus Lindhé.{kontrollerad && ` Uppgifterna från Mäklarringen kontrollerades ${datum(kontrollerad)}.`} Pris
        och tillgänglighet kan ha ändrats, så se alltid originalannonsen.
      </small>
    </footer>
  )
}
