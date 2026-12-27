import type { Metadata } from 'next'
import { Bekrafta } from '@/components/Inloggning'

export const metadata: Metadata = {
  title: 'Logga in',
  robots: { index: false, follow: false },
  // Adressen innehåller en engångsnyckel och ska inte följa med till någon annan sida.
  referrer: 'no-referrer',
}

export default async function Bekraftelsesida({ searchParams }: { searchParams: Promise<{ lank?: string | string[] }> }) {
  const { lank } = await searchParams
  return <Bekrafta lank={typeof lank === 'string' && lank ? lank : '0'} />
}
