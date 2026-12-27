import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Sidan finns inte' }

export default function FinnsInte() {
  return (
    <div className="pg">
      <h1>Sidan finns inte</h1>
      <p>
        Adressen kan vara felskriven eller ha ändrats. Alla hem hittar du i listan. Hör sidan till ditt konto behöver du{' '}
        <Link href="/logga-in">logga in</Link> först.
      </p>
      <div className="row">
        <Link className="btn" href="/hem">
          Se alla hem
        </Link>
        <Link className="btn line" href="/">
          Till startsidan
        </Link>
      </div>
    </div>
  )
}
