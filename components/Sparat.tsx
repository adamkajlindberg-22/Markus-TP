'use client'
import Link from 'next/link'
import { STATUS, decimal, kommalista, kr, namn, pris, storlekEllerForm, tillSalu } from '@/lib/format.ts'
import { satJamfor, satSparat } from '@/lib/minne.ts'
import type { HemKort } from '@/lib/typer.ts'
import { Anteckning } from './Anteckning'
import { Foto } from './Foto'
import { MejlKnapp } from './Knappar'
import { andra, useKlar, useMinne } from './minnet'
import { useSajt } from './Sajt'

export function Sparat() {
  const { valj, visa } = useSajt()
  const minne = useMinne()
  const klar = useKlar()
  const sparade = valj(minne.saved)

  if (!klar) {
    return (
      <div className="pg">
        <h1>Sparat</h1>
      </div>
    )
  }
  if (!sparade.length) {
    return (
      <div className="pg">
        <h1>Sparat</h1>
        <p>Du har inte sparat något hem ännu. Tryck på hjärtat på ett hem så hamnar det här.</p>
        <div className="row">
          <Link className="btn" href="/hem">
            Se alla hem
          </Link>
          <Link className="btn line" href="/svep">
            Svep bland hemmen
          </Link>
        </div>
      </div>
    )
  }

  const jamfor = (slug: string, pa: boolean) => {
    if (satJamfor(minne, slug, pa)) andra((m) => satJamfor(m, slug, pa) ?? m)
    else visa('Du kan jämföra tre hem åt gången')
  }

  return (
    <div className="pg">
      <h1>Sparat</h1>
      <p>Anteckna det du vill minnas och kryssa i två eller tre hem för att jämföra dem.</p>
      {sparade.map((h) => (
        <div className="sl" key={h.slug}>
          <Link href={`/hem/${h.slug}`} aria-hidden="true" tabIndex={-1}>
            <Foto bild={h.bild} sizes="230px" />
          </Link>
          <div>
            <h2>
              <Link href={`/hem/${h.slug}`}>{h.titel}</Link>
            </h2>
            <p>{kommalista([h.tillagg, storlekEllerForm(h), h.omrade])}</p>
            <p>
              <b>{pris(h)}</b>
            </p>
            <label className="chk">
              <input
                type="checkbox"
                checked={minne.cmp.includes(h.slug)}
                onChange={(e) => jamfor(h.slug, e.target.checked)}
              />
              Jämför<span className="sr"> {namn(h)}</span>
            </label>
          </div>
          <div className="nt">
            <Anteckning slug={h.slug} etikett={`Anteckning om ${namn(h)}`} exempel="Din anteckning" />
          </div>
          <button type="button" className="link" onClick={() => andra((m) => satSparat(m, h.slug, false))}>
            Ta bort<span className="sr"> {namn(h)}</span>
          </button>
        </div>
      ))}
      <Jamforelse hem={valj(minne.cmp)} />
      <div className="row" style={{ marginTop: 44 }}>
        <MejlKnapp sort="lista">Skicka listan till Markus</MejlKnapp>
      </div>
    </div>
  )
}

const RADER: [string, (h: HemKort) => string | null | false][] = [
  ['Pris', (h) => h.pris !== null && pris(h)],
  ['Pris per m²', (h) => tillSalu(h) && h.pris !== null && h.boarea !== null && kr(h.pris / h.boarea)],
  ['Avgift per månad', (h) => h.avgift !== null && kr(h.avgift)],
  ['Rum', (h) => h.rum !== null && decimal(h.rum)],
  ['Boarea', (h) => h.boarea !== null && `${decimal(h.boarea)} m²`],
  ['Område', (h) => h.omrade],
  ['Boendeform', (h) => h.boendeform],
  ['Finns här', (h) => h.egenskaper.join(', ')],
  ['Status', (h) => STATUS[h.status]],
]

function Jamforelse({ hem }: { hem: HemKort[] }) {
  if (hem.length < 2) return null
  return (
    <div className="cmp" tabIndex={0} role="group" aria-label="Jämförelse">
      <table>
        <thead>
          <tr>
            <td>
              <span className="sr">Egenskap</span>
            </td>
            {hem.map((h) => (
              <th scope="col" key={h.slug}>
                {namn(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {RADER.map(([rubrik, varde]) => (
            <tr key={rubrik}>
              <th scope="row">{rubrik}</th>
              {hem.map((h) => (
                <td key={h.slug}>{varde(h) || 'Ej angivet'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
