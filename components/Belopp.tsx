'use client'
import type { ReactNode } from 'react'
import { heltal } from '@/lib/format.ts'

type Props = { etikett: ReactNode; hjalp?: string; varde: number | null; satt: (kr: number | null) => void }

/** Ett belopp i kronor. Siffrorna grupperas medan man skriver, och tomt är tomt, inte noll. */
export function Belopp({ etikett, hjalp, varde, satt }: Props) {
  return (
    <label className="fld">
      <span>{etikett}</span>
      <span className="belopp">
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={varde === null ? '' : heltal(varde)}
          onChange={(e) => {
            const siffror = e.target.value.replace(/\D/g, '').slice(0, 9)
            satt(siffror ? Number(siffror) : null)
          }}
        />
        <span aria-hidden="true">kr</span>
      </span>
      {hjalp && <small>{hjalp}</small>}
    </label>
  )
}
