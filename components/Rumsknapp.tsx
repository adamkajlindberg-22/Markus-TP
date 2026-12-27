'use client'
import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { TESTVERSION } from '@/lib/testversion.ts'
import { useSajt } from './Sajt'

/** Skapar ett rum för två och öppnar det. */
export function Rumsknapp({ linje, children }: { linje?: boolean; children: ReactNode }) {
  const { visa } = useSajt()
  const router = useRouter()
  const [skapar, setSkapar] = useState(false)
  if (TESTVERSION) return <p className="note">Svep tillsammans går inte att prova i testversionen, eftersom den saknar server.</p>

  async function skapa() {
    if (skapar) return
    setSkapar(true)
    try {
      const svar = await fetch('/api/svep', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      const s: { kod?: string; fel?: string } = await svar.json()
      if (s.kod) return router.push(`/svep/${s.kod}`)
      visa(s.fel ?? 'Det gick inte att skapa rummet. Försök igen om en stund.')
    } catch {
      visa('Det gick inte att skapa rummet. Kontrollera uppkopplingen och försök igen.')
    }
    setSkapar(false)
  }
  return (
    <button type="button" className={linje ? 'btn line' : 'btn'} aria-disabled={skapar || undefined} onClick={skapa}>
      {skapar ? 'Skapar rummet' : children}
    </button>
  )
}
