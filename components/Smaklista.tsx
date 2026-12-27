import { decimal } from '@/lib/format.ts'
import type { Smak } from '@/lib/smak.ts'

export function Smaklista({ smak }: { smak: Smak | null }) {
  if (!smak?.drag.length) return null
  return (
    <div className="taste">
      <h2>Det här återkommer</h2>
      <ul>
        {smak.drag.slice(0, 4).map((d) => (
          <li key={d.namn}>
            <b>{d.namn}</b>
            <br />
            {d.varfor}
          </li>
        ))}
        {smak.mellanstorlek !== null && (
          <li>
            <b>Runt {decimal(smak.mellanstorlek)} m²</b>
            <br />
            mellanstorleken bland dina val
          </li>
        )}
      </ul>
    </div>
  )
}
