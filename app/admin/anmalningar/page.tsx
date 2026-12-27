import type { Metadata } from 'next'
import { Inkorg } from '@/components/admin/Inkorg'
import { med } from '@/lib/databas.ts'
import { adminAnmalningar } from '@/lib/maklare-sql.ts'
import { kravMaklare } from '@/lib/vakt.ts'

export const metadata: Metadata = { title: 'Anmälningar' }

export default async function Anmalningssida() {
  const vem = await kravMaklare()
  const inkorg = await med((db) => adminAnmalningar(db, vem))
  return (
    <div className="pg adminsida">
      <h1>Anmälningar</h1>
      <Inkorg {...inkorg} />
    </div>
  )
}
