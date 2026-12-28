import { cookies } from 'next/headers'
import { userAgent } from 'next/server'
import { raknaBesok } from '@/lib/besok-sql.ts'
import { med } from '@/lib/databas.ts'
import { arUuid, lasJson } from '@/lib/http.ts'
import { KONTOKAKA } from '@/lib/kaka.ts'
import { larma } from '@/lib/larm.ts'

/** Räknar ett besök på ett hem. Svaret är tomt vad som än händer, så att sidan aldrig störs. */
export async function POST(req: Request) {
  const data = await lasJson(req)
  if (!(data instanceof Response) && typeof data.hem === 'string' && !userAgent(req).isBot) {
    const { hem } = data
    const konto = (await cookies()).get(KONTOKAKA)?.value
    try {
      await med((db) => raknaBesok(db, hem, arUuid(konto) ? konto : null))
    } catch (fel) {
      larma('Besöket gick inte att räkna', fel)
    }
  }
  return new Response(null, { status: 204 })
}
