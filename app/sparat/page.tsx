import type { Metadata } from 'next'
import { Sparat } from '@/components/Sparat'

export const metadata: Metadata = { title: 'Sparat', robots: { index: false, follow: false } }

export default function Sparatsida() {
  return <Sparat />
}
