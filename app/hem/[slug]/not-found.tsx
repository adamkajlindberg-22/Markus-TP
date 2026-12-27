import Link from 'next/link'
import { MejlKnapp } from '@/components/Knappar'

export default function HemmetFinnsInte() {
  return (
    <div className="pg">
      <h1>Hemmet finns inte här längre</h1>
      <p>Det kan vara sålt, eller så är adressen felskriven. Se vilka hem som finns nu, eller fråga Markus.</p>
      <div className="row">
        <Link className="btn" href="/hem">
          Se alla hem
        </Link>
        <MejlKnapp sort="hej" linje>
          Skriv till Markus
        </MejlKnapp>
      </div>
    </div>
  )
}
