import Image from 'next/image'
import Link from 'next/link'
import { STATUS, decimal, heltal, kommalista, kr, namn, pris, storlek, tillSalu } from '@/lib/format.ts'
import { TELEFON, TELEFONLANK } from '@/lib/kontakt.ts'
import { tillKort } from '@/lib/kort.ts'
import { knappForHem } from '@/lib/mejl.ts'
import type { Hem } from '@/lib/typer.ts'
import { Anteckning } from './Anteckning'
import { Bildspel } from './Bladdra'
import { Kalkyl } from './Kalkyl'
import { Handlingsrad } from './Handlingsrad'
import { Ikon } from './Ikon'
import { DelaKnapp, MejlKnapp, SparaKnapp } from './Knappar'
import { Planritning } from './Planritning'
import { Visningstider } from './Visningstider'

export const fakta = (h: Hem) =>
  [
    ['Boendeform', h.boendeform],
    ['Status', STATUS[h.status] + (h.hyrkop ? ', möjligt som hyrköp' : '')],
    ['Område', h.omrade],
    ['Rum', h.rum && decimal(h.rum)],
    ['Boarea', h.boarea && `${decimal(h.boarea)} m²`],
    ['Biarea', h.biarea && `${decimal(h.biarea)} m²`],
    ['Tomt', h.tomt && `${heltal(h.tomt)} m²`],
    ['Pris', h.pris && tillSalu(h) && pris(h)],
    ['Pris per m²', h.pris && !h.franPris && h.boarea && tillSalu(h) && kr(h.pris / h.boarea)],
    ['Månadsavgift', h.avgift && `${kr(h.avgift)} per månad`],
    ['Om avgiften', h.avgiftKommentar],
    ['Driftkostnad', h.drift && `${kr(h.drift)} per år`],
  ].filter((rad): rad is [string, string] => Boolean(rad[1]))

export const bilderna = (h: Hem) => (h.foton.length ? h.foton : h.planritning ? [h.planritning] : [])

/**
 * Allt om ett hem. Används av hemmets sida och av mäklarens förhandsgranskning, så att de alltid ser
 * likadana ut. I förhandsgranskningen går det inte att spara, anteckna eller skicka något.
 */
export function Hemmet({ hem: h, forhand = false }: { hem: Hem; forhand?: boolean }) {
  const kort = tillKort(h)
  const bilder = bilderna(h)
  const salt = !tillSalu(h)
  return (
    <>
      {bilder.length > 0 && <Bildspel slug={h.slug} namn={namn(h)} bilder={bilder} plan={h.planritning} />}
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
          {h.annonslank && (
            <a className="link" href={h.annonslank} target="_blank" rel="noopener">
              Läs hela annonsen hos Mäklarringen
            </a>
          )}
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
              <Planritning namn={namn(h)} plan={h.planritning} />
            </section>
          )}
          {h.visaKalkyl && !salt && <Kalkyl pris={h.pris} avgift={h.avgift} drift={h.drift} hyrkop={h.hyrkop} />}
          <section className="blk" inert={forhand}>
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
        <aside className="box" aria-label="Pris och kontakt" inert={forhand}>
          <p className="big">{pris(h)}</p>
          <p className="laget">
            {salt ? 'Hemmet är inte längre till salu. Berätta vad du söker, så letar Markus åt dig.' : STATUS[h.status]}
            {!salt && h.avgift && `, avgift ${kr(h.avgift)} per månad`}
          </p>
          {salt ? (
            <MejlKnapp sort="wish">Beskriv vad du söker</MejlKnapp>
          ) : (
            <>
              <Visningstider visningar={h.visningar} kalender={`/hem/${h.slug}/kalender`} />
              <MejlKnapp sort="hem" hem={kort} visningar={h.visningar}>
                {knappForHem(h, h.visningar)}
              </MejlKnapp>
              <div className="valen">
                <SparaKnapp slug={h.slug} />
                <DelaKnapp titel={namn(h)} />
                <Link className="val" prefetch={false} href={`/hem/${h.slug}/skriv-ut`}>
                  <Ikon namn="skriv" />
                  Skriv ut inför visningen
                </Link>
                {h.hus && (
                  <Link className="val" href={`/kvarteret?hem=${h.slug}`}>
                    <Ikon namn="map" />
                    Visa i kvarteret
                  </Link>
                )}
              </div>
            </>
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
      {!salt && !forhand && <Handlingsrad hem={kort} visningar={h.visningar} />}
    </>
  )
}
