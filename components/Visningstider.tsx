'use client'
import { useEffect, useState } from 'react'
import { kommande, stor, tid } from '@/lib/tid.ts'
import { TESTVERSION } from '@/lib/testversion.ts'
import type { Visning } from '@/lib/typer.ts'

/** Sidan kan vara ritad för en stund sedan, så tider som hunnit passera tas bort i webbläsaren. */
export function Visningstider({ visningar, kalender }: { visningar: Visning[]; /** Adressen som lämnar ut kalenderfiler. */ kalender?: string }) {
  const [nu, setNu] = useState(0)
  useEffect(() => setNu(Date.now()), [])
  const kvar = kommande(visningar, nu)
  if (!kvar.length) return null
  return (
    <div className="tider">
      <h2>{kvar.length === 1 ? 'Visning' : 'Visningar'}</h2>
      <ul>
        {kvar.map((v) => (
          <li key={v.id}>
            {stor(tid(v))}
            {v.fullbokad && <b> Fullbokad</b>}
            {kalender && !v.fullbokad && !TESTVERSION && (
              <a className="link" href={`${kalender}?visning=${v.id}`}>
                Lägg i kalendern<span className="sr">, visningen {tid(v)}</span>
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
