import type { Metadata } from 'next'
import Link from 'next/link'
import { Besoksdiagram } from '@/components/admin/Besoksdiagram'
import { besoken } from '@/lib/besok-sql.ts'
import { med } from '@/lib/databas.ts'
import { heltal, namn } from '@/lib/format.ts'
import { dagtext, kortdag } from '@/lib/tid.ts'
import { kravMaklare } from '@/lib/vakt.ts'

export const metadata: Metadata = { title: 'Besök' }

export default async function Besokssida() {
  const vem = await kravMaklare()
  const { hem, dagar, sedan } = await med((db) => besoken(db, vem))
  const summa = dagar.reduce((s, d) => s + d.antal, 0)
  return (
    <div className="pg adminsida">
      <Link className="link" href="/admin">
        Till dina hem
      </Link>
      <h1>Besök</h1>
      {sedan ? (
        <>
          <p>
            Hemmen har öppnats {heltal(summa)} {summa === 1 ? 'gång' : 'gånger'} de senaste 30 dagarna. Räkningen började{' '}
            {kortdag(sedan).replace(' ', '\u00a0')}.
          </p>
          <Besoksdiagram dagar={dagar} />
          <details>
            <summary className="link">Visa dagarna i en tabell</summary>
            <table className="siffror">
              <caption className="sr">Besök per dag</caption>
              <thead>
                <tr>
                  <th scope="col">Dag</th>
                  <th scope="col">Besök</th>
                </tr>
              </thead>
              <tbody>
                {dagar.toReversed().map((d) => (
                  <tr key={d.dag}>
                    <th scope="row">{dagtext(d.dag)}</th>
                    <td>{heltal(d.antal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
          <h2>Per hem</h2>
          <table className="siffror">
            <caption className="sr">Besök per hem</caption>
            <thead>
              <tr>
                <th scope="col">Hem</th>
                <th scope="col">7 dagar</th>
                <th scope="col">30 dagar</th>
                <th scope="col">Totalt</th>
              </tr>
            </thead>
            <tbody>
              {hem.map((h) => (
                <tr key={h.id}>
                  <th scope="row">
                    <Link href={`/admin/hem/${h.id}`}>{namn(h)}</Link>
                  </th>
                  <td>{heltal(h.vecka)}</td>
                  <td>{heltal(h.manad)}</td>
                  <td>{heltal(h.totalt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p>Inga besök har räknats än. De räknas när någon öppnar ett hem på sidan.</p>
      )}
      <p className="note">
        Varje gång ett hem öppnas räknas som ett besök, så samma person kan räknas flera gånger. Dina egna besök räknas inte
        när du är inloggad. Vem som har besökt sidan sparas aldrig.
      </p>
    </div>
  )
}
