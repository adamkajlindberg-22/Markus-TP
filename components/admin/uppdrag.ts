'use client'
import { useRouter } from 'next/navigation'
import { useCallback, useTransition } from 'react'
import { useSajt } from '../Sajt'

export type Svar = { ok: true; id?: string } | { ok: false; fel: string; falt?: Record<string, string>; /** En annan enhet hann före. */ krock?: true }

const UTLOGGAD = 'Du har loggats ut. Det du har skrivit finns kvar. Logga in igen under Konto.'
const INGET_NAT = 'Det gick inte att spara. Kontrollera uppkopplingen och försök igen.'

export async function skicka(adress: string, init: RequestInit): Promise<Svar> {
  try {
    const svar = await fetch(adress, { method: 'POST', ...init })
    // Driften kan säga nej till en för stor fil innan den når sidan, och svarar då inte med JSON.
    if (svar.status === 413) return { ok: false, fel: 'Filen är för stor för att skickas.' }
    const data = await svar.json()
    if (svar.ok) return { ok: true, id: data.id }
    return { ok: false, fel: svar.status === 401 ? UTLOGGAD : (data.fel ?? INGET_NAT), falt: data.falt, krock: data.krock }
  } catch {
    return { ok: false, fel: INGET_NAT }
  }
}

/** Utför något som mäklare och hämtar sidans uppgifter på nytt. Fel visas längst ned om inte `tyst` är satt. */
export function useUppdrag() {
  const router = useRouter()
  const { visa } = useSajt()
  const [uppdaterar, starta] = useTransition()
  const utfor = useCallback(
    async (data: { gor: string; id?: string; [k: string]: unknown }, { klart, tyst }: { klart?: string; tyst?: boolean } = {}) => {
      const svar = await skicka('/api/admin', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      if (svar.ok || svar.krock) starta(() => router.refresh())
      if (svar.ok ? klart : !tyst) visa(svar.ok ? klart! : svar.fel)
      return svar
    },
    [router, visa],
  )
  return { utfor, uppdaterar }
}
