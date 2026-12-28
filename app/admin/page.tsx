import Link from 'next/link'
import { Foto } from '@/components/Foto'
import { Hamtning } from '@/components/admin/Hamtning'
import { Saknade } from '@/components/admin/Saknade'
import { med } from '@/lib/databas.ts'
import { STATUS, kommalista, namn } from '@/lib/format.ts'
import { adminLista, type AdminRad } from '@/lib/maklare-sql.ts'
import { kravMaklare } from '@/lib/vakt.ts'

const antal = (n: number, en: string, flera: string) => (n === 0 ? null : n === 1 ? `1 ${en}` : `${n} ${flera}`)

function Lista({ rubrik, hem }: { rubrik: string; hem: AdminRad[] }) {
  if (!hem.length) return null
  return (
    <section className="hemlista">
      <h2>
        {rubrik} ({hem.length})
      </h2>
      <ul>
        {hem.map((h) => (
          <li key={h.id}>
            <Link className="mini" href={`/admin/hem/${h.id}`}>
              <Foto bild={h.bild} sizes="110px" />
              <span>
                <b>{namn(h)}</b>
                <span>{kommalista([h.omrade, STATUS[h.status].toLowerCase(), antal(h.visningar, 'visning', 'visningar')])}</span>
                {h.borta > 0 && (
                  <span className="hjalp">
                    {antal(h.borta, 'bokad visning är borttagen hos Mäklarringen', 'bokade visningar är borttagna hos Mäklarringen')}
                  </span>
                )}
                {h.utanRum > 0 && <span className="hjalp">{antal(h.utanRum, 'bild saknar rum', 'bilder saknar rum')}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default async function Adminsida() {
  const vem = await kravMaklare()
  const { hem, hamtning, senastLyckad } = await med((db) => adminLista(db, vem))
  return (
    <div className="pg adminsida">
      <h1>Dina hem</h1>
      <Saknade hem={hem.filter((h) => h.saknas)} />
      <div className="row">
        <Link className="btn" href="/admin/hem/ny">
          Lägg till ett hem
        </Link>
        <Link className="btn line" href="/admin/ej-annonserade">
          Hem som inte annonseras
        </Link>
        <Link className="btn line" href="/admin/besok">
          Se besöken
        </Link>
      </div>
      <Hamtning hamtning={hamtning} senastLyckad={senastLyckad} />
      <Lista rubrik="Utkast" hem={hem.filter((h) => !h.syns)} />
      <Lista rubrik="Syns på sidan" hem={hem.filter((h) => h.syns && h.status !== 'sald')} />
      <Lista rubrik="Sålda" hem={hem.filter((h) => h.syns && h.status === 'sald')} />
    </div>
  )
}
