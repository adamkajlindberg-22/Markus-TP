import type { Metadata } from 'next'
import Image from 'next/image'
import { Salja } from '@/components/avsnitt'
import { Omdomen } from '@/components/Bladdra'
import { Saljkalkyl } from '@/components/Saljkalkyl'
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
      <figure className="vy">
        <Image src="/bilder/hem/taby-park-hogst-upp/omradet.webp" alt="Gata med nybyggda hus i Täby Park, sedd uppifrån" width={1600} height={1067} sizes="100vw" />
        <figcaption>Utsikt över Täby Park</figcaption>
      </figure>
      <Saljkalkyl />
      <Omdomen />
    </>
  )
}
