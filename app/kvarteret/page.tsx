import type { Metadata } from 'next'
import { Suspense } from 'react'
import { Kvarteret, KvarteretUrAdressen } from '@/components/Kvarteret'
import { allaHus } from '@/lib/hem-data.ts'
import { TESTVERSION } from '@/lib/testversion.ts'

export const metadata: Metadata = {
  title: 'Kvarteret, karta över Täby Park',
  description: 'En karta över Täby Park där ljuset följer klockan. Husen som lyser har hem till salu hos Markus Lindhé.',
  alternates: { canonical: '/kvarteret' },
}

export default async function Kartsida({ searchParams }: PageProps<'/kvarteret'>) {
  if (TESTVERSION) {
    const hus = await allaHus()
    return (
      <Suspense fallback={<Kvarteret hus={hus} niva={1} />}>
        <KvarteretUrAdressen hus={hus} />
      </Suspense>
    )
  }
  const { hem } = await searchParams
  const start = typeof hem === 'string' ? hem : undefined
  return <Kvarteret key={start} hus={await allaHus()} niva={1} start={start} nu={Date.now()} />
}
