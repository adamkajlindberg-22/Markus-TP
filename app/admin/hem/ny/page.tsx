import type { Metadata } from 'next'
import Link from 'next/link'
import { NyttHem } from '@/components/admin/NyttHem'
import { med } from '@/lib/databas.ts'
import { adminForslag } from '@/lib/maklare-sql.ts'
import { kravMaklare } from '@/lib/vakt.ts'

export const metadata: Metadata = { title: 'Lägg till ett hem' }

export default async function NySida() {
  const vem = await kravMaklare()
  const { omraden } = await med((db) => adminForslag(db, vem))
  return (
    <div className="pg adminsida">
      <Link className="link" href="/admin">
        Till dina hem
      </Link>
      <h1>Lägg till ett hem</h1>
      <p>Hemmet blir ett utkast. Du fyller i resten, lägger till bilder och publicerar när det är klart.</p>
      <NyttHem omraden={omraden} />
    </div>
  )
}
