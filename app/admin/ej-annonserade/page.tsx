import type { Metadata } from 'next'
import Link from 'next/link'
import { Dolda } from '@/components/admin/Dolda'
import { med } from '@/lib/databas.ts'
import { mina } from '@/lib/ej-annonserade-sql.ts'
import { kravMaklare } from '@/lib/vakt.ts'

export const metadata: Metadata = { title: 'Hem som inte annonseras' }

export default async function Doldasida() {
  const vem = await kravMaklare()
  return (
    <div className="pg adminsida">
      <Link className="link" href="/admin">
        Till dina hem
      </Link>
      <h1>Hem som inte annonseras</h1>
      <p>Besökaren ser område, boendeform, storlek och en ungefärlig prisnivå. Adressen visas aldrig, och antalet på sidan räknas härifrån.</p>
      <Dolda hem={await med((db) => mina(db, vem))} />
    </div>
  )
}
