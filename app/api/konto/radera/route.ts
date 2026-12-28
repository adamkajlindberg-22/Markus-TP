import { med } from '@/lib/databas.ts'
import { lasJson, svara } from '@/lib/http.ts'
import { glomInloggning, kravInloggning } from '@/lib/inloggning.ts'
import { raderaKonto } from '@/lib/konto-sql.ts'
import { larma } from '@/lib/larm.ts'

export async function POST(req: Request) {
  const data = await lasJson(req)
  if (data instanceof Response) return data
  const vem = await kravInloggning()
  if (vem instanceof Response) return vem
  try {
    await med((db) => raderaKonto(db, vem.id))
  } catch (fel) {
    larma('Kontot gick inte att radera', fel)
    return svara({ fel: 'Det gick inte att radera kontot.' }, 503)
  }
  await glomInloggning()
  return svara({})
}
