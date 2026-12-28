import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Hemmet, bilderna } from '@/components/Hemmet'
import { Rutnat } from '@/components/Kort'
import { RaknaBesok } from '@/components/RaknaBesok'
import { Tillbaka } from '@/components/Tillbaka'
import { namn, sokbeskrivning } from '@/lib/format.ts'
import { allaHem, hemmet } from '@/lib/hem-data.ts'
import { tillKort } from '@/lib/kort.ts'
import { liknande } from '@/lib/liknande.ts'
import { SAJT_URL } from '@/lib/sajt.ts'
import { hemJsonLd } from '@/lib/strukturerad-data.ts'

type Props = { params: Promise<{ slug: string }> }

export const generateStaticParams = async () => (await allaHem()).map(({ slug }) => ({ slug }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const h = await hemmet((await params).slug)
  if (!h) return { title: 'Hemmet finns inte här' }
  return {
    title: `${namn(h)}, ${h.omrade}`,
    description: sokbeskrivning(h, h.rubrik ?? h.beskrivning[0] ?? null),
    alternates: { canonical: `/hem/${h.slug}` },
  }
}

export default async function Hemsida({ params }: Props) {
  const { slug } = await params
  const h = await hemmet(slug)
  if (!h) notFound()

  const strukturerad = hemJsonLd({ ...tillKort(h), rubrik: h.rubrik, bilder: bilderna(h).map((b) => b.fil) }, SAJT_URL)

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(strukturerad).replace(/</g, '\\u003c') }}
      />
      <RaknaBesok hem={h.slug} />
      <Tillbaka />
      <Hemmet hem={h} />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="head">
          <h2>Liknande hem</h2>
        </div>
        <Rutnat hem={liknande(h, await allaHem()).map(tillKort)} niva={3} />
      </section>
    </>
  )
}
