import type { Metadata } from 'next'
import { Salja } from '@/components/avsnitt'
import { Omdomen } from '@/components/Bladdra'

export const metadata: Metadata = {
  title: 'Sälja hem i Täby',
  description: 'Boka en kostnadsfri värdering med Markus Lindhé på Mäklarringen Täby, eller berätta om ditt hem först.',
  alternates: { canonical: '/salja' },
}

export default function Saljsida() {
  return (
    <>
      <Salja niva={1} />
      <Omdomen />
    </>
  )
}
