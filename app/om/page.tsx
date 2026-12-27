import type { Metadata } from 'next'
import { OmMarkus } from '@/components/avsnitt'
import { Omdomen } from '@/components/Bladdra'

export const metadata: Metadata = {
  title: 'Om Markus, mäklare i Täby',
  description: 'Markus Lindhé är uppvuxen i Täby och fastighetsmäklare på Mäklarringen Täby. Läs vad säljarna säger.',
  alternates: { canonical: '/om' },
}

export default function Omsida() {
  return (
    <>
      <OmMarkus niva={1} />
      <Omdomen />
    </>
  )
}
