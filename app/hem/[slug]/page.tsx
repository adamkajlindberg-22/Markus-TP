import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Anteckning } from '@/components/Anteckning'
import { Bildspel } from '@/components/Bladdra'
import { Kalkyl } from '@/components/Kalkyl'
import { MejlKnapp, SparaKnapp } from '@/components/Knappar'
import { Rutnat } from '@/components/Kort'
import { Tillbaka } from '@/components/Tillbaka'
import { STATUS, decimal, heltal, kommalista, kr, namn, pris, sokbeskrivning, storlek } from '@/lib/format.ts'
import { allaHem, hemmet } from '@/lib/hem-data.ts'
import { TELEFON, TELEFONLANK } from '@/lib/kontakt.ts'
import { tillKort } from '@/lib/kort.ts'
import { liknande } from '@/lib/liknande.ts'
import { knappForHem } from '@/lib/mejl.ts'
import { SAJT_URL } from '@/lib/sajt.ts'
import { hemJsonLd } from '@/lib/strukturerad-data.ts'
import type { Hem } from '@/lib/typer.ts'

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

const fakta = (h: Hem) =>
  [
    ['Boendeform', h.boendeform],
    ['Status', STATUS[h.status] + (h.hyrkop ? ', möjligt som hyrköp' : '')],
    ['Område', h.omrade],
    ['Rum', h.rum && decimal(h.rum)],
    ['Boarea', h.boarea && `${decimal(h.boarea)} m²`],
    ['Biarea', h.biarea && `${decimal(h.biarea)} m²`],
    ['Tomt', h.tomt && `${heltal(h.tomt)} m²`],
    ['Pris', h.pris && pris(h)],
    ['Månadsavgift', h.avgift && `${kr(h.avgift)} per månad`],
    ['Om avgiften', h.avgiftKommentar],
    ['Driftkostnad', h.drift && `${kr(h.drift)} per år`],
  ].filter((rad): rad is [string, string] => Boolean(rad[1]))

export default async function Hemsida({ params }: Props) {
  const { slug } = await params
  const h = await hemmet(slug)
  if (!h) notFound()

  const kort = tillKort(h)
  const bilder = h.foton.length ? h.foton : h.planritning ? [h.planritning] : []
  const strukturerad = hemJsonLd({ ...kort, rubrik: h.rubrik, bilder: bilder.map((b) => b.fil) }, SAJT_URL)

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(strukturerad).replace(/</g, '\\u003c') }}
      />
      <Tillbaka />
      {bilder.length > 0 && <Bildspel namn={namn(h)} bilder={bilder} />}
      <div className="det">
        <div className="bd">
          <h1 style={{ '--ord': Math.max(...h.titel.split(' ').map((ord) => ord.length)) } as React.CSSProperties}>{h.titel}</h1>
          <p className="sub">{kommalista([h.tillagg, storlek(h), h.omrade])}</p>
          <p className="hl">{h.rubrik}</p>
          {h.beskrivning.map((stycke) => (
            <p key={stycke}>{stycke}</p>
          ))}
          {h.bildnotis && <p className="note">{h.bildnotis}</p>}
          {h.hojdpunkter.length > 0 && (
            <ul className="pl">
              {h.hojdpunkter.map((punkt) => (
                <li key={punkt}>{punkt}</li>
              ))}
            </ul>
          )}
          <a className="link" href={h.annonslank} target="_blank" rel="noopener">
            Läs hela annonsen hos Mäklarringen
          </a>
          <section className="blk">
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
          {h.planritning && h.foton.length > 0 && (
            <section className="blk">
              <h2>Planritning</h2>
              <div className="plan-b">
                <Image
                  src={h.planritning.fil}
                  alt={h.planritning.alt}
                  width={h.planritning.bredd}
                  height={h.planritning.hojd}
                  sizes="(max-width: 1080px) 90vw, 60vw"
                />
              </div>
            </section>
          )}
          {h.visaKalkyl && <Kalkyl pris={h.pris} avgift={h.avgift} drift={h.drift} hyrkop={h.hyrkop} />}
          <section className="blk">
            <h2>Dina anteckningar</h2>
            <Anteckning
              slug={h.slug}
              etikett={`Anteckningar om ${namn(h)}`}
              exempel="Frågor till visningen, känslan i rummet, vad grannhuset skuggar"
              rader={4}
            />
            <p className="note">Bara du ser det du skriver här.</p>
          </section>
        </div>
        <aside className="box" aria-label="Pris och kontakt">
          <p className="big">{pris(h)}</p>
          <p style={{ color: 'var(--mute)', margin: '6px 0 16px' }}>
            {STATUS[h.status]}
            {h.avgift && `, avgift ${kr(h.avgift)} per månad`}
          </p>
          <MejlKnapp sort="hem" hem={kort}>
            {knappForHem(h)}
          </MejlKnapp>
          <SparaKnapp slug={h.slug} />
          {h.hus && (
            <Link className="btn line" href={`/kvarteret?hem=${h.slug}`}>
              Visa i kvarteret
            </Link>
          )}
          <div className="who">
            <Image src="/bilder/markus.webp" alt="" width={498} height={645} sizes="80px" />
            <div>
              <b>Markus Lindhé</b>
              <br />
              <a href={TELEFONLANK}>{TELEFON}</a>
              {h.medmaklare && (
                <>
                  <br />
                  <span className="note">Säljs tillsammans med {h.medmaklare}</span>
                </>
              )}
            </div>
          </div>
        </aside>
      </div>
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="head">
          <h2>Liknande hem</h2>
        </div>
        <Rutnat hem={liknande(h, await allaHem()).map(tillKort)} niva={3} />
      </section>
    </>
  )
}
