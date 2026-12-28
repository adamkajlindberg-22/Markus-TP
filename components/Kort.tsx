import Link from 'next/link'
import { STATUS, kommalista, namn, pris, storlekEllerForm, undertext } from '@/lib/format.ts'
import { blandat, kortklass } from '@/lib/rutnat.ts'
import type { HemKort } from '@/lib/typer.ts'
import { Kortfoto } from './Kortfoto'
import { Foto } from './Foto'
import { Hjarta } from './Knappar'

type Niva = 2 | 3
type KortProps = { hem: HemKort; niva: Niva; klass?: string; sizes: string; direkt?: boolean }

function Kort({ hem, niva, klass, sizes, direkt }: KortProps) {
  const Rubrik = `h${niva}` as const
  return (
    <article className={klass ? `card ${klass}` : 'card'}>
      <div style={{ position: 'relative' }}>
        <Kortfoto hem={hem} sizes={sizes} direkt={direkt} />
        <span className={`tag ${hem.status}`}>{STATUS[hem.status]}</span>
      </div>
      <Hjarta hem={hem} />
      <div className="cap">
        <Rubrik>
          <Link href={`/hem/${hem.slug}`}>{hem.titel}</Link>
        </Rubrik>
        <span className="pr">{pris(hem)}</span>
        <p className="su">
          {undertext(hem)}
          {hem.tillagg && (
            <>
              <br />
              {hem.tillagg}
            </>
          )}
        </p>
      </div>
    </article>
  )
}

/** Listan växlar mellan breda och smala kort när den har fler än fyra hem. */
export function Rutnat({ hem, niva, direkt = 0 }: { hem: HemKort[]; niva: Niva; direkt?: number }) {
  const mix = blandat(hem.length)
  return (
    <div className={mix ? 'grid mix' : 'grid'}>
      {hem.map((h, i) => {
        const klass = kortklass(i, hem.length)
        const bred = klass === 'w12' ? '100vw' : mix && i % 5 < 2 ? '58vw' : '34vw'
        return (
          <Kort
            key={h.slug}
            hem={h}
            niva={niva}
            klass={klass}
            sizes={`(max-width: 760px) 100vw, ${bred}`}
            direkt={i < direkt}
          />
        )
      })}
    </div>
  )
}

/** Liten rad med bild, för kartan, svepet och kontot. */
export function Mini({ hem }: { hem: HemKort }) {
  return (
    <Link className="mini" href={`/hem/${hem.slug}`}>
      <Foto bild={hem.bild} sizes="110px" />
      <span>
        <b>{namn(hem)}</b>
        <span>{kommalista([storlekEllerForm(hem), hem.pris ? pris(hem) : STATUS[hem.status].toLowerCase()])}</span>
      </span>
    </Link>
  )
}
