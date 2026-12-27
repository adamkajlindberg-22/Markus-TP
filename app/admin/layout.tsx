import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { Meny } from '@/components/admin/Meny'
import { med } from '@/lib/databas.ts'
import { adminLista } from '@/lib/maklare-sql.ts'
import { kravMaklare } from '@/lib/vakt.ts'

export const metadata: Metadata = { title: 'Mäklarens vy', robots: { index: false, follow: false } }

export default async function Layout({ children }: { children: ReactNode }) {
  const vem = await kravMaklare()
  const { nyaAnmalningar } = await med((db) => adminLista(db, vem))
  return (
    <>
      <Meny nya={nyaAnmalningar} />
      {children}
    </>
  )
}
