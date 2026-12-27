import type { Metadata } from 'next'
import { LoggaIn } from '@/components/Inloggning'

export const metadata: Metadata = { title: 'Logga in', robots: { index: false, follow: false } }

export default function Inloggningssida() {
  return <LoggaIn />
}
