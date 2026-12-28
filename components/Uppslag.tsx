import Link from 'next/link'
import { STATUS, kommalista, pris, undertext } from '@/lib/format.ts'
import { tillKort } from '@/lib/kort.ts'
import type { Hem } from '@/lib/typer.ts'
import { Kortfoto } from './Kortfoto'
import { Hjarta } from './Knappar'

/** Det första hemmet i Markus urval får ett eget uppslag, med fotot ända ut i kanten. */
export function Uppslag({ hem: h }: { hem: Hem }) {
  const kort = tillKort(h)
  return (
    <article className="uppslag card">
      <Kortfoto hem={kort} sizes="(max-width: 760px) 100vw, 64vw" />
      <Hjarta hem={kort} />
      <div className="tx">
        <p className="lage">{STATUS[h.status]}</p>
        <h3>
          <Link href={`/hem/${h.slug}`}>{h.titel}</Link>
        </h3>
        <p className="su">{kommalista([h.tillagg, undertext(kort)])}</p>
        {h.rubrik && <p className="hl">{h.rubrik}</p>}
        <p className="pr">{pris(h)}</p>
      </div>
    </article>
  )
}
