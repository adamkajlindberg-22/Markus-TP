import Link from 'next/link'
import { datum } from '@/lib/format.ts'
import { INTEGRITETSPOLICY, MAKLARRINGEN, MEJL, TELEFON, TELEFONLANK } from '@/lib/kontakt.ts'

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
          <a href={INTEGRITETSPOLICY} target="_blank" rel="noopener">
            Integritetspolicy
          </a>
        </li>
      </ul>
      <small>
        Objekt och bilder kommer från Mäklarringen och Markus Lindhé.{kontrollerad && ` Uppgifterna från Mäklarringen kontrollerades ${datum(kontrollerad)}.`} Pris
        och tillgänglighet kan ha ändrats, så se alltid originalannonsen. Bilden högst upp på startsidan och bilden till
        ”Högst upp i Täby Park” är AI-bearbetade efter{' '}
        <a
          href="https://commons.wikimedia.org/wiki/File:Centrala_T%C3%A4by_Park,_fotat_i_juni_2025.jpg"
          target="_blank"
          rel="noopener"
        >
          ett foto av Wafflelover2025
        </a>{' '}
        på Wikimedia Commons och får användas enligt{' '}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">
          CC BY-SA 4.0
        </a>
        .
      </small>
    </footer>
  )
}
