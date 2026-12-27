import { revalidateTag } from 'next/cache'
import { after } from 'next/server'
import { mejlaAnmalan, mejlaResten, sparaAnmalan } from '@/lib/anmalan-sql.ts'
import { lasAnmalan } from '@/lib/anmalan.ts'
import { med } from '@/lib/databas.ts'
import { innanforGransen } from '@/lib/grans.ts'
import { avsandare, lasJson, svara } from '@/lib/http.ts'
import { kravInloggning } from '@/lib/inloggning.ts'
import { mejlaMarkus } from '@/lib/post.ts'

/** Den inloggades id. En anmälan ska gå fram även om inloggningen strular, då utan koppling till kontot. */
async function avsandarkonto(req: Request) {
  if (!/(^|;\s*)konto=/.test(req.headers.get('cookie') ?? '')) return null
  try {
    const vem = await kravInloggning()
    return vem instanceof Response ? null : vem.id
  } catch (fel) {
    console.error('Inloggningen gick inte att läsa', fel)
    return null
  }
}

export async function POST(req: Request) {
  const data = await lasJson(req)
  if (data instanceof Response) return data
  // Fältet syns inte på sidan, så bara robotar fyller i det.
  if (data.webbplats) return svara({ fel: 'Meddelandet stoppades av skräppostskyddet. Ring eller mejla i stället.' }, 400)
  const last = lasAnmalan(data)
  if ('fel' in last) return svara({ fel: 'Något i formuläret behöver rättas.', falt: last.fel }, 400)

  const { anmalan } = last
  try {
    if (!(await med((db) => innanforGransen(db, 'anmalan', avsandare(req.headers), 10, '1 hour')))) {
      return svara({ fel: 'Det har skickats många meddelanden härifrån. Vänta en timme, eller ring eller mejla.' }, 429)
    }
    const konto = await avsandarkonto(req)
    const svar = await med((db) => sparaAnmalan(db, anmalan, konto))
    if (anmalan.visning) revalidateTag('hem', { expire: 0 })
    if (svar !== 'sparad') {
      const visning = svar === 'full' ? 'Den visningen är fullbokad. Välj en annan tid.' : 'Den tiden finns inte längre. Välj en annan.'
      return svara({ fel: 'Tiden går inte att välja.', falt: { visning } }, 409)
    }
  } catch (fel) {
    console.error('Anmälan gick inte att spara', fel)
    return svara({ fel: 'Det gick inte att skicka just nu.' }, 503)
  }

  // Härifrån är anmälan i säkerhet. Går mejlet inte iväg nu skickas det vid nästa anmälan eller omtag.
  after(async () => {
    const { fel } = await med((db) => mejlaResten(db, mejlaMarkus))
    for (const f of fel) console.error('En anmälan väntar fortfarande på att mejlas', f)
  })
  try {
    await med((db) => mejlaAnmalan(db, anmalan.id, mejlaMarkus))
    return svara({ mejlad: true })
  } catch (fel) {
    console.error('Anmälan är sparad men gick inte att mejla', fel)
    return svara({ mejlad: false })
  }
}
