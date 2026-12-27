'use client'
import Link from 'next/link'
import { useRef, useState } from 'react'
import { TYPER } from '@/lib/anmalan.ts'
import type { AdminAnmalan, Anmalningsstatus, Inkorg as Data } from '@/lib/maklare-sql.ts'
import { tidskort } from '@/lib/tid.ts'
import { SakerKnapp } from '../SakerKnapp'
import { useUppdrag } from './uppdrag'

const FLIKAR: [Anmalningsstatus, string][] = [
  ['ny', 'Ny'],
  ['kontaktad', 'Kontaktad'],
  ['klar', 'Klar'],
]
const TOMT: Record<Anmalningsstatus, string> = {
  ny: 'Inga nya anmälningar. När någon hör av sig från sidan hamnar det här.',
  kontaktad: 'Ingen här. Markera en anmälan som Kontaktad när du har hört av dig.',
  klar: 'Ingen här. Markera en anmälan som Klar när inget mer ska göras.',
}

const svarsmejl = (a: AdminAnmalan) =>
  `mailto:${a.epost}?subject=${encodeURIComponent(a.hem ?? `Ditt meddelande till Markus Lindhé`)}&body=${encodeURIComponent(`Hej ${a.namn.split(' ')[0]}!\n\n`)}`

export function Inkorg({ anmalningar, antal }: Data) {
  const { utfor } = useUppdrag()
  const [flik, setFlik] = useState<Anmalningsstatus>('ny')
  const lista = useRef<HTMLDivElement>(null)
  const har = anmalningar.filter((a) => a.status === flik)

  const satt = async (a: AdminAnmalan, status: Anmalningsstatus, text: string) => {
    if (a.status === status) return
    const svar = await utfor({ gor: 'anmalan', id: a.id, status }, { klart: `${a.namn} ligger nu under ${text}` })
    // Anmälan lämnar fliken, så fokus flyttas till listan i stället för att försvinna.
    if (svar.ok) lista.current?.focus()
  }

  return (
    <>
      <div className="seg" role="group" aria-label="Status">
        {FLIKAR.map(([status, text]) => (
          <button key={status} type="button" aria-pressed={flik === status} onClick={() => setFlik(status)}>
            {text} ({antal[status]})
          </button>
        ))}
      </div>
      <div ref={lista} tabIndex={-1} className="inkorg" role="region" aria-label="Anmälningar">
        {har.length === 0 && <p>{TOMT[flik]}</p>}
        {har.map((a) => (
          <article key={a.id}>
            <h2>{a.namn}</h2>
            <p className="note">
              {TYPER[a.typ]}
              {a.hem && (
                <>
                  {' om '}
                  <Link href={`/admin/hem/${a.hemId}`}>{a.hem}</Link>
                </>
              )}
              , {tidskort(a.skapad)}
            </p>
            {a.visning && (
              <p>
                <b>Vald visning: {tidskort(a.visning)}</b>
              </p>
            )}
            <p className="medd">{a.meddelande}</p>
            {!a.mejlad && <p className="note">Mejlet till dig är försenat och skickas igen automatiskt.</p>}
            <div className="row">
              {a.telefon && (
                <a className="btn" href={`tel:${a.telefon.replace(/[^\d+]/g, '')}`}>
                  Ring {a.telefon}
                </a>
              )}
              {a.epost && (
                <a className={a.telefon ? 'btn line' : 'btn'} href={svarsmejl(a)}>
                  Mejla {a.namn.split(' ')[0]}
                </a>
              )}
            </div>
            {a.epost && <p className="note">{a.epost}</p>}
            <div className="row statusrad">
              <div className="val3" role="group" aria-label={`Status för ${a.namn}`}>
                {FLIKAR.map(([status, text]) => (
                  <button key={status} type="button" aria-pressed={a.status === status} onClick={() => satt(a, status, text)}>
                    {text}
                  </button>
                ))}
              </div>
              <SakerKnapp
                text="Radera"
                dolt={`anmälan från ${a.namn}`}
                fraga="Tryck igen för att radera"
                gor={async () => {
                  const svar = await utfor({ gor: 'anmalanradera', id: a.id }, { klart: 'Anmälan är raderad' })
                  if (svar.ok) lista.current?.focus()
                }}
              />
            </div>
          </article>
        ))}
      </div>
      {antal[flik] > har.length && <p className="note">Bara de {har.length} senaste visas.</p>}
    </>
  )
}
