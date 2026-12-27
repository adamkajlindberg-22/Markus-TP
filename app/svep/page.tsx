import type { Metadata } from 'next'
import { Svep } from '@/components/Svep'

export const metadata: Metadata = {
  title: 'Svep bland hemmen',
  description: 'Svep åt höger om du gillar hemmet. Efter tre favoriter ser du vad de har gemensamt.',
  alternates: { canonical: '/svep' },
}

export default function Svepsida() {
  return <Svep />
}
