import { laggUpp, taBortFiler } from '@/lib/bildlager.ts'
import { med } from '@/lib/databas.ts'
import { forminska } from '@/lib/forminska.ts'
import { arUuid, svara } from '@/lib/http.ts'
import { larma } from '@/lib/larm.ts'
import { laggTillBild } from '@/lib/maklare-sql.ts'
import { kravMaklareApi } from '@/lib/vakt.ts'
import { visaAndringen } from '@/lib/visa-andringen.ts'

const MAX_STORLEK = 20_000_000

/**
 * Tar emot en bild i taget. Telefonen har redan förminskat den, så det går fort även på mobilnätet.
 * Kravet på bildformat hindrar andra webbplatser från att skicka något i mäklarens namn.
 */
export async function POST(req: Request) {
  if (!req.headers.get('content-type')?.startsWith('image/')) return svara({ fel: 'Filen är inte en bild.' }, 415)
  const hem = new URL(req.url).searchParams.get('hem')
  if (!arUuid(hem)) return svara({ fel: 'Fel format.' }, 400)
  try {
    const vem = await kravMaklareApi()
    if (vem instanceof Response) return vem
    if (Number(req.headers.get('content-length')) > MAX_STORLEK) return svara({ fel: 'Bilden är för stor.' }, 413)
    const original = Buffer.from(await req.arrayBuffer())
    if (original.length > MAX_STORLEK) return svara({ fel: 'Bilden är för stor.' }, 413)
    const bild = await forminska(original)
    if (!bild) return svara({ fel: 'Bilden gick inte att läsa. Spara den som JPG och försök igen.' }, 400)

    const fil = await laggUpp(hem, bild.data)
    try {
      const id = await med((db) => laggTillBild(db, vem, hem, { typ: 'foto', fil, alt: '', rum: null, bredd: bild.bredd, hojd: bild.hojd }))
      visaAndringen()
      return svara({ id })
    } catch (fel) {
      await taBortFiler([fil])
      throw fel
    }
  } catch (fel) {
    larma('Bilden gick inte att spara', fel)
    return svara({ fel: 'Bilden gick inte att spara just nu.' }, 503)
  }
}
