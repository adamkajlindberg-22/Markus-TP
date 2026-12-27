'use client'
import Link from 'next/link'
import type { AdminRad, Svar } from '@/lib/maklare-sql.ts'
import { namn } from '@/lib/format.ts'
import { useUppdrag } from './uppdrag'

const VAL: [Svar, string, string][] = [
  ['sald', 'Markera som såld', 'Hemmet är markerat som sålt'],
  ['dolj', 'Dölj hemmet', 'Hemmet är dolt och ligger bland utkasten'],
  ['behall', 'Behåll som det är', 'Hemmet ligger kvar som förut'],
]

/** Hem som har försvunnit från Mäklarringen. De ligger kvar på sidan tills Markus har svarat. */
export function Saknade({ hem }: { hem: AdminRad[] }) {
  const { utfor } = useUppdrag()
  return hem.map((h) => (
    <section className="priv" key={h.id} aria-label={`${namn(h)} saknas hos Mäklarringen`}>
      <p>
        <b>
          <Link href={`/admin/hem/${h.id}`}>{namn(h)}</Link> finns inte längre på din sida hos Mäklarringen.
        </b>{' '}
        Det ligger kvar här tills du bestämmer.
      </p>
      <div className="row">
        {VAL.map(([svar, text, klart]) => (
          <button key={svar} type="button" className="btn line" onClick={() => utfor({ gor: 'saknas', id: h.id, svar }, { klart })}>
            {text}
          </button>
        ))}
      </div>
    </section>
  ))
}
