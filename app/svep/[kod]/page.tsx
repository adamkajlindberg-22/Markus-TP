import type { Metadata } from 'next'
import { Sveprum } from '@/components/Sveprum'
import { med } from '@/lib/databas.ts'
import { rumsnyckel } from '@/lib/rumskaka.ts'
import { KODEN, oppnaRum } from '@/lib/sveprum-sql.ts'

export const metadata: Metadata = {
  title: 'Svep tillsammans',
  description: 'Svep var för sig och se vilka hem ni båda gillar.',
  robots: { index: false, follow: false },
}

/** Att öppna länken räknas inte som att gå med, så förhandsvisningar i chattar tar ingen plats. */
export default async function Rumssida({ params }: { params: Promise<{ kod: string }> }) {
  const { kod } = await params
  const nyckel = await rumsnyckel()
  const borjan = KODEN.test(kod) ? await med((db) => oppnaRum(db, kod, nyckel)) : ({ lage: 'borta' } as const)
  return <Sveprum key={kod} kod={kod} borjan={borjan} />
}
