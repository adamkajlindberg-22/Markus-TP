import { Visningar } from '@/components/admin/Visningar'
import { hemForMaklaren } from '@/lib/hem-admin.ts'

export default async function Visningssida({ params }: { params: Promise<{ id: string }> }) {
  const { id, syns, visningar } = await hemForMaklaren((await params).id)
  return <Visningar key={id} hem={{ id, syns, visningar }} />
}
