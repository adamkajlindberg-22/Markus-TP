import type { Metadata } from 'next'
import Link from 'next/link'
import { Hemmet } from '@/components/Hemmet'
import { hemForMaklaren } from '@/lib/hem-admin.ts'
import { somBesokarenSer } from '@/lib/maklare-sql.ts'

export const metadata: Metadata = { title: 'Förhandsgranska' }

export default async function Forhandsgranska({ params }: { params: Promise<{ id: string }> }) {
  const hem = await hemForMaklaren((await params).id)
  return (
    <>
      <div className="forhand">
        <p>
          <b>Så här ser besökaren hemmet.</b> {hem.syns ? 'Det syns på sidan.' : 'Det är inte publicerat än.'}
        </p>
        <Link className="btn line" href={`/admin/hem/${hem.id}`}>
          Tillbaka till ändringarna
        </Link>
      </div>
      <Hemmet hem={somBesokarenSer(hem)} forhand />
    </>
  )
}
