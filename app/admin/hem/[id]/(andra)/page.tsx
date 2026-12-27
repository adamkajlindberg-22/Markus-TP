import { Uppgifter } from '@/components/admin/Uppgifter'
import { med } from '@/lib/databas.ts'
import { hemForMaklaren } from '@/lib/hem-admin.ts'
import { adminForslag } from '@/lib/maklare-sql.ts'
import { kravMaklare } from '@/lib/vakt.ts'

export default async function Uppgiftssida({ params }: { params: Promise<{ id: string }> }) {
  const [vem, { id }] = await Promise.all([kravMaklare(), params])
  const [hem, forslag] = await Promise.all([hemForMaklaren(id), med((db) => adminForslag(db, vem))])
  return <Uppgifter key={id} hem={hem} forslag={forslag} />
}
