import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { fakta } from '@/components/Hemmet'
import { Fragor, SkrivUt } from '@/components/Utskrift'
import { Visningstider } from '@/components/Visningstider'
import { kommalista, namn, pris, storlek, tillSalu } from '@/lib/format.ts'
import { allaHem, hemmet } from '@/lib/hem-data.ts'
import { TELEFON } from '@/lib/kontakt.ts'

type Props = { params: Promise<{ slug: string }> }

export const generateStaticParams = async () => (await allaHem()).map(({ slug }) => ({ slug }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const h = await hemmet((await params).slug)
  return { title: h ? `Inför visningen av ${namn(h)}` : 'Hemmet finns inte här', robots: { index: false, follow: true } }
}

/** Allt att ta med på visningen, på ett papper eller två. */
export default async function Utskriftssida({ params }: Props) {
  const h = await hemmet((await params).slug)
  if (!h) notFound()
  return (
    <div className="pg utskrift">
      <p className="skarm">
        <Link className="link" href={`/hem/${h.slug}`}>
          Tillbaka till hemmet
        </Link>
      </p>
      <h1>{h.titel}</h1>
      <p>{kommalista([h.tillagg, storlek(h), h.omrade])}</p>
      <p className="utpris">{pris(h)}</p>
      <SkrivUt />
      {tillSalu(h) && <Visningstider visningar={h.visningar} />}
      <section>
        <h2>Fakta</h2>
        <dl className="fact">
          {fakta(h).map(([rubrik, varde]) => (
            <div key={rubrik}>
              <dt>{rubrik}</dt>
              <dd>{varde}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="fragor">
        <h2>Dina frågor</h2>
        <Fragor slug={h.slug} />
      </section>
      {h.planritning && (
        <section className="ritningsblad">
          <h2>Planritning</h2>
          <Image src={h.planritning.fil} alt={h.planritning.alt} width={h.planritning.bredd} height={h.planritning.hojd} sizes="(max-width: 900px) 92vw, 800px" loading="eager" />
        </section>
      )}
      <p className="note">Markus Lindhé, Mäklarringen Täby, {TELEFON}. Uppgifterna kan ha ändrats sedan utskriften.</p>
    </div>
  )
}
