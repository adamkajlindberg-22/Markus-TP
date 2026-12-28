import Image from 'next/image'
import Link from 'next/link'
import { beskrivDolt, rubrikForDolda, type Dolt } from '@/lib/ej-annonserade.ts'
import { BOKA_VARDERING, BOOLI, TELEFON, TELEFONLANK } from '@/lib/kontakt.ts'
import { MejlKnapp } from './Knappar'

type Niva = { niva: 1 | 2 }

/** Fler än så visas som ett antal, så att avsnittet inte blir en lång lista. */
const MAX_DOLDA = 6

export function Salja({ niva, dolda }: Niva & { dolda: Dolt[] }) {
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
        <p className="rakna">
          <Link className="link" href="/salja#rakna">
            Räkna på vad som blir kvar när du har sålt
          </Link>
        </p>
      </div>
      <div className="und" style={{ marginTop: 0 }}>
        <Under>{rubrikForDolda(dolda.length)}</Under>
        {dolda.length > 0 ? (
          <>
            <ul className="dolda">
              {dolda.slice(0, MAX_DOLDA).map((h) => (
                <li key={h.id}>{beskrivDolt(h)}</li>
              ))}
            </ul>
            <p>{dolda.length > MAX_DOLDA && `Och ${dolda.length - MAX_DOLDA} till. `}{dolda.length === 1 ? 'Säljaren har godkänt att det nämns här.' : 'Säljarna har godkänt att de nämns här.'} Berätta vad du söker, så får du veta mer.</p>
          </>
        ) : (
          <p>Skriv vad du letar efter, så vet Markus vad du väntar på när nya hem kommer in.</p>
        )}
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
      <div className="valv">
        {[3, 2, 1].map((n) => (
          <i key={n} style={{ '--n': n } as React.CSSProperties} />
        ))}
        <div className="arch">
          <Image src="/bilder/markus.webp" alt="Markus Lindhé" width={498} height={645} sizes="(max-width: 760px) 80vw, 460px" />
        </div>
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
