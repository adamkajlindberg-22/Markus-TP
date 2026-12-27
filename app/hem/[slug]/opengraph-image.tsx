import { notFound } from 'next/navigation'
import { bildkalla } from '@/lib/bildkalla.ts'
import { STORLEK, delningsbild } from '@/lib/delningsbild'
import { STATUS, namn, pris, storlekEllerForm } from '@/lib/format.ts'
import { allaHem, hemmet } from '@/lib/hem-data.ts'

export const alt = 'Hemmet med bild, storlek och pris'
export const size = STORLEK
export const contentType = 'image/png'

/** Bilderna ritas när sidan byggs, så att en delad länk visas direkt. */
export const generateStaticParams = async () => (await allaHem()).map(({ slug }) => ({ slug }))

export default async function Bild({ params }: { params: Promise<{ slug: string }> }) {
  const h = await hemmet((await params).slug)
  if (!h) notFound()
  return delningsbild({
    rubrik: namn(h),
    rader: [storlekEllerForm(h), h.omrade, h.pris ? pris(h) : STATUS[h.status]],
    bild: h.bild,
    bildtext: bildkalla(h.bild?.fil),
  })
}
