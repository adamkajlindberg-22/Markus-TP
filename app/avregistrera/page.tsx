import type { Metadata } from 'next'
import { Avregistrera } from '@/components/Avregistrera'

export const metadata: Metadata = { title: 'Sluta få mejl', robots: { index: false, follow: false }, referrer: 'no-referrer' }

export default async function Avregistreringssida({ searchParams }: { searchParams: Promise<{ n?: string | string[] }> }) {
  const { n } = await searchParams
  return <Avregistrera nyckel={typeof n === 'string' ? n : ''} />
}
