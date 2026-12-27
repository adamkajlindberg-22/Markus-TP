import type { Metadata } from 'next'
import { Konto } from '@/components/Konto'

export const metadata: Metadata = { title: 'Mitt konto', robots: { index: false, follow: false } }

export default function Kontosida() {
  return <Konto />
}
