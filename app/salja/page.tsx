import type { Metadata } from 'next'
import { Salja } from '@/components/avsnitt'
import { Omdomen } from '@/components/Bladdra'
import { allaDolda } from '@/lib/hem-data.ts'

export const metadata: Metadata = {
  title: 'Sälja hem i Täby',
  description: 'Boka en kostnadsfri värdering med Markus Lindhé på Mäklarringen Täby, eller berätta om ditt hem först.',
  alternates: { canonical: '/salja' },
}

export default async function Saljsida() {
  return (
    <>
      <Salja niva={1} dolda={await allaDolda()} />
      <Omdomen />
    </>
  )
}
