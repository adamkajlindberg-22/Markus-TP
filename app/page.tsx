import type { Metadata } from 'next'
import { getImageProps } from 'next/image'
import Link from 'next/link'
import { OmMarkus, Salja, Svepreklam } from '@/components/avsnitt'
import { Omdomen } from '@/components/Bladdra'
import { GamlaLankar } from '@/components/GamlaLankar'
import { Rutnat } from '@/components/Kort'
import { Kvarteret } from '@/components/Kvarteret'
import { Uppslag } from '@/components/Uppslag'
import { allaDolda, allaHus, hemTillSalu } from '@/lib/hem-data.ts'
import { tillKort } from '@/lib/kort.ts'
import { BAS } from '@/lib/testversion.ts'

export const metadata: Metadata = { alternates: { canonical: '/' } }

/** Ett uppslag och sedan ett varv i rutnätet. */
const URVAL = 6

const startbild = getImageProps({
  src: '/bilder/taby-park.webp',
  alt: 'Grön innergård med pergola mellan husen i Täby Park',
  width: 1600,
  height: 1214,
  // Bilden fyller höjden på kurvan, så den är bredare än vad som syns. På datorn öppnas den till hela bredden.
  sizes: '(max-width: 760px) 140vw, (max-width: 1080px) 76vw, 100vw',
  loading: 'eager',
  fetchPriority: 'high',
}).props

export default async function Startsida() {
  const [hem, hus, dolda] = await Promise.all([hemTillSalu(), allaHus(), allaDolda()])
  const [forsta, ...resten] = hem.slice(0, URVAL)
  return (
    <>
      <GamlaLankar />
      <div className="hero-ram">
        <section className="hero">
          <div className="hero-t">
            <h1>Hitta hem i Täby med någon som växt upp här</h1>
            <p>
              Markus Lindhé är fastighetsmäklare på Mäklarringen. Just nu har han {hem.length} hem, från en etta i Täby Park
              till en villa på höjden i Täljö.
            </p>
            <div className="row">
              <Link className="btn sky" href="/hem">
                Se alla hem
              </Link>
              <Link className="btn ghost" href="/svep">
                Svep bland hemmen
              </Link>
            </div>
          </div>
          <div className="oval">
            {[4, 3, 2, 1].map((n) => (
              <i key={n} style={{ '--n': n } as React.CSSProperties} />
            ))}
            <picture>
              {/* Stående mobiler visar bara mitten av bilden. Beskärningen ger samma utsnitt i en mindre fil. */}
              <source
                media="(max-width: 760px) and (max-aspect-ratio: 7/10)"
                srcSet={`${BAS}/bilder/taby-park-mobil.webp`}
                width={640}
                height={640}
              />
              <img {...startbild} />
            </picture>
          </div>
          <p className="credit" style={{ margin: 0, fontSize: 13 }}>
            Innergården vid Boulevarden 21 i Täby Park
          </p>
        </section>
      </div>

      <section className="sec" id="till-salu">
        <div className="head">
          <h2>Hem till salu</h2>
          <p>
            Tidigt ute lönar sig. De flesta hemmen här är på väg ut till försäljning, så hör av dig innan visningen är
            satt.
          </p>
        </div>
        {forsta && <Uppslag hem={forsta} />}
        <Rutnat hem={resten.map(tillKort)} niva={3} />
        <div className="row more">
          <Link className="btn line" href="/hem">
            Se alla {hem.length} hem
          </Link>
        </div>
      </section>

      <Kvarteret hus={hus} niva={2} />
      <Svepreklam />
      <Salja niva={2} dolda={dolda} />
      <OmMarkus niva={2} />
      <Omdomen />
    </>
  )
}
