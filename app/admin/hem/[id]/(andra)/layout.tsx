import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Hemmeny } from '@/components/admin/Meny'
import { Publicering } from '@/components/admin/Publicering'
import { namn } from '@/lib/format.ts'
import { hemForMaklaren } from '@/lib/hem-admin.ts'

type Props = { params: Promise<{ id: string }>; children: ReactNode }

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  return { title: `Ändra ${namn(await hemForMaklaren((await params).id))}` }
}

export default async function Hemlayout({ params, children }: Props) {
  const { id, slug, syns, status, franMaklarringen, bilder, ...hem } = await hemForMaklaren((await params).id)
  return (
    <div className="pg adminsida">
      <Link className="link" href="/admin">
        Till dina hem
      </Link>
      <h1>{namn(hem)}</h1>
      <Publicering hem={{ id, slug, syns, status, franMaklarringen }} utanRum={bilder.filter((b) => !b.alt).length} bilder={bilder.length} />
      <Hemmeny id={id} />
      {children}
    </div>
  )
}
