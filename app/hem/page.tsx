import type { Metadata } from 'next'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { Hemlista } from '@/components/Hemlista'
import { Rutnat } from '@/components/Kort'
import { hemTillSalu } from '@/lib/hem-data.ts'
import { tillKort } from '@/lib/kort.ts'
import { TESTVERSION } from '@/lib/testversion.ts'

export const metadata: Metadata = {
  title: 'Hem till salu i Täby',
  description: 'Alla hem som Markus Lindhé på Mäklarringen säljer just nu. Filtrera på område, rum, yta och pris.',
  alternates: { canonical: '/hem' },
}

export default async function AllaHem() {
  // Filtren ligger i adressen, så listan ritas för varje besök. Då stämmer den redan innan sidan har vaknat.
  if (!TESTVERSION) await connection()
  return (
    <section className="sec">
      <div className="head">
        <h1>Hem till salu</h1>
        <p>
          Tidigt ute lönar sig. De flesta hemmen här är på väg ut till försäljning, så hör av dig innan visningen är satt.
        </p>
      </div>
      {TESTVERSION ? (
        <Suspense fallback={<Rutnat hem={(await hemTillSalu()).map(tillKort)} niva={2} direkt={2} />}>
          <Hemlista />
        </Suspense>
      ) : (
        <Hemlista />
      )}
    </section>
  )
}
