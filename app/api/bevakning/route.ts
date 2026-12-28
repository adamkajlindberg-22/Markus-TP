import { bevakningar, sattBevakning, type Bevakningsval } from '@/lib/bevakning-sql.ts'
import { med } from '@/lib/databas.ts'
import { lasJson, svara } from '@/lib/http.ts'
import { kontotFinnsInte, kravInloggning, saknarAnvandare } from '@/lib/inloggning.ts'
import { larma } from '@/lib/larm.ts'
import { arObjekt, lasFilter } from '@/lib/minne.ts'

/** Slår på eller av mejl om nya hem, `{ id, filter, pa }` eller `{ id, smak: true, pa }`. Svarar med allt som är på. */
export async function POST(req: Request) {
  const data = await lasJson(req)
  if (data instanceof Response) return data
  const vem = await kravInloggning()
  if (vem instanceof Response) return vem
  // En flik kan vara kvar från när någon annan var inloggad.
  if (data.id !== vem.id) return svara({ fel: 'Någon annan är inloggad.' }, 409)
  const { pa } = data
  const vad = data.smak === true ? { smak: true as const } : arObjekt(data.filter) ? { filter: lasFilter(data.filter) } : null
  if (!vad || typeof pa !== 'boolean' || JSON.stringify(vad).length > 2000) return svara({ fel: 'Fel format.' }, 400)
  try {
    if (!(await med((db) => sattBevakning(db, vem.id, { ...vad, pa } as Bevakningsval)))) return svara({ fel: 'Du har redan 100 sparade sökningar.' }, 422)
    return svara(await med((db) => bevakningar(db, vem.id)))
  } catch (fel) {
    if (saknarAnvandare(fel)) return kontotFinnsInte()
    larma('Bevakningen gick inte att spara', fel)
    return svara({ fel: 'Det gick inte att spara.' }, 503)
  }
}
