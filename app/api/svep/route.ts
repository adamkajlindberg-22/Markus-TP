import { med } from '@/lib/databas.ts'
import { innanforGransen } from '@/lib/grans.ts'
import { avsandare, lasJson, svara } from '@/lib/http.ts'
import { larma } from '@/lib/larm.ts'
import { minRumsnyckel } from '@/lib/rumskaka.ts'
import { skapaRum } from '@/lib/sveprum-sql.ts'

/** Skapar ett rum för två. Den som skapar det är med direkt. */
export async function POST(req: Request) {
  const data = await lasJson(req)
  if (data instanceof Response) return data
  try {
    if (!(await med((db) => innanforGransen(db, 'sveprum', avsandare(req.headers), 20, '1 hour')))) {
      return svara({ fel: 'Det har skapats många rum härifrån. Vänta en timme och försök igen.' }, 429)
    }
    const nyckel = await minRumsnyckel()
    return svara({ kod: await med((db) => skapaRum(db, nyckel)) })
  } catch (fel) {
    larma('Sveprummet gick inte att skapa', fel)
    return svara({ fel: 'Det gick inte att skapa rummet just nu. Försök igen om en stund.' }, 503)
  }
}
