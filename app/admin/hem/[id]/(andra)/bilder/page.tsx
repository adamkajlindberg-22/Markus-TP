import { Bilder } from '@/components/admin/Bilder'
import { hemForMaklaren } from '@/lib/hem-admin.ts'

export default async function Bildsida({ params }: { params: Promise<{ id: string }> }) {
  const { id, titel, bilder } = await hemForMaklaren((await params).id)
  return <Bilder key={id} hem={{ id, titel, bilder }} />
}
