import { med } from '@/lib/databas.ts'
import { tvatta } from '@/lib/felrapport.ts'
import { farRapportera } from '@/lib/grans.ts'
import { avsandare, lasJson } from '@/lib/http.ts'
import { larma } from '@/lib/larm.ts'

const text = (v: unknown, langst: number) => (typeof v === 'string' ? v.slice(0, langst) : '')

/** Tar emot fel från sidans skript i webbläsaren. Vem som helst kan skicka hit, så antalet är begränsat och texten tvättas. */
export async function POST(req: Request) {
  const data = await lasJson(req)
  if (!(data instanceof Response) && text(data.text, 1)) {
    try {
      if (await med((db) => farRapportera(db, avsandare(req.headers)))) {
        const fel = Object.assign(new Error(tvatta(text(data.text, 500))), {
          name: text(data.namn, 60) || 'Error',
          stack: text(data.stack, 5000),
        })
        await larma('Fel i webbläsaren', fel, { sida: text(data.sida, 200), platform: 'javascript' })
      }
    } catch (fel) {
      larma('Felrapporten gick inte att ta emot', fel)
    }
  }
  return new Response(null, { status: 204 })
}
