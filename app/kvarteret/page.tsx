import type { Metadata } from 'next'
import { Kvarteret } from '@/components/Kvarteret'
import { allaHus } from '@/lib/hem-data.ts'

export const metadata: Metadata = {
  title: 'Kvarteret, karta över Täby Park',
  description: 'En karta över Täby Park i skymning. Husen som lyser har hem till salu hos Markus Lindhé.',
  alternates: { canonical: '/kvarteret' },
}

export default async function Kartsida({ searchParams }: PageProps<'/kvarteret'>) {
  const { hem } = await searchParams
  const start = typeof hem === 'string' ? hem : undefined
  return <Kvarteret key={start} hus={await allaHus()} niva={1} start={start} />
}
