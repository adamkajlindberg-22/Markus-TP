import Image from 'next/image'
import Link from 'next/link'
import { BOKA_VARDERING, BOOLI, TELEFON, TELEFONLANK } from '@/lib/kontakt.ts'
import { MejlKnapp } from './Knappar'

type Niva = { niva: 1 | 2 }

export function Salja({ niva }: Niva) {
  const Rubrik = `h${niva}` as const
  const Under = niva === 1 ? 'h2' : 'h3'
  return (
    <section className="sec two" id="salja">
      <div>
        <Rubrik>Fundera på att sälja?</Rubrik>
        <p className="lead">
          Värderingen är kostnadsfri. Välj en tid i Markus kalender, eller berätta om hemmet först så återkommer han till
          dig.
        </p>
        <div className="row">
          <a className="btn" target="_blank" rel="noopener" href={BOKA_VARDERING}>
            Boka värdering
          </a>
          <MejlKnapp sort="sell" linje>
            Berätta om ditt hem
          </MejlKnapp>
        </div>
      </div>
      <div className="und" style={{ marginTop: 0 }}>
        {/* Siffran 22 ska bekräftas av Markus före lansering, annars tas den bort. */}
        <Under>22 hem i Täby Park som inte annonseras</Under>
        <p>
          Markus har fler hem än de du ser här, som ännu inte ligger ute öppet. Berätta vad du söker så kan han matcha dig
          med dem.
        </p>
        <MejlKnapp sort="wish" linje>
          Beskriv vad du söker
        </MejlKnapp>
      </div>
    </section>
  )
}

export function OmMarkus({ niva }: Niva) {
  const Rubrik = `h${niva}` as const
  return (
    <section className="om" id="om">
      <div className="arch">
        <Image src="/bilder/markus.webp" alt="Markus Lindhé" width={498} height={645} sizes="330px" />
      </div>
      <div className="tx">
        <Rubrik>Uppvuxen i Täby, mäklare i Täby</Rubrik>
        <p className="lead">
          Markus arbetar med Täby och Vallentuna och ansvarar för nyproduktion på Mäklarringen Täby. Säljarna beskriver
          honom som lugn, lyhörd och ärlig.
        </p>
        <div className="nums">
          <div>
            <b>5,0</b>
            <span>av 5 i snitt från 72 omdömen</span>
          </div>
          <div>
            <b>22</b>
            <span>sålda hem på sex månader</span>
          </div>
          <div>
            <b>103,5</b>
            <span>miljoner kronor sammanlagt</span>
          </div>
        </div>
        <p className="note">
          Siffrorna kommer från{' '}
          <a href={BOOLI} target="_blank" rel="noopener">
            Markus profil på Booli
          </a>
          , hämtade 27 december 2026.
        </p>
        <div className="row" style={{ marginTop: 24 }}>
          <a className="btn" href={TELEFONLANK}>
            Ring {TELEFON}
          </a>
          <MejlKnapp sort="hej" linje>
            Skriv till Markus
          </MejlKnapp>
        </div>
      </div>
    </section>
  )
}

const SOLFJADER = [
  { fil: '/bilder/hem/norra-parkpromenaden-37/1.webp', x: '-130px', r: '-9deg' },
  { fil: '/bilder/hem/vintergaloppsgatan-41/2.webp', x: '130px', r: '8deg' },
  { fil: '/bilder/hem/vinnarcirkeln-15/1.webp', x: '0px', r: '-1deg' },
]

export function Svepreklam() {
  return (
    <section className="tease">
      <div className="tx">
        <h2>Svep fram din smak</h2>
        <p>
          Dra hem åt höger om du gillar dem och åt vänster om du inte gör det. Efter några svep ser du vad dina favoriter
          har gemensamt.
        </p>
        <Link className="btn" href="/svep">
          Börja svepa
        </Link>
      </div>
      <div className="fan" aria-hidden="true">
        {SOLFJADER.map((b) => (
          <Image
            key={b.fil}
            src={b.fil}
            alt=""
            width={720}
            height={480}
            sizes="560px"
            style={{ '--x': b.x, '--r': b.r } as React.CSSProperties}
          />
        ))}
      </div>
    </section>
  )
}
