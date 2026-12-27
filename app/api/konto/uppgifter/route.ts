import { med } from '@/lib/databas.ts'
import { svara } from '@/lib/http.ts'
import { kravInloggning } from '@/lib/inloggning.ts'
import { uppgifter } from '@/lib/konto-sql.ts'

/** Allt som finns sparat om den inloggade. */
export async function GET() {
  const vem = await kravInloggning()
  if (vem instanceof Response) return vem
  try {
    return svara({ mejl: vem.epost, hamtad: new Date().toISOString(), ...(await med((db) => uppgifter(db, vem.id))) })
  } catch (fel) {
    console.error('Uppgifterna gick inte att hämta', fel)
    return svara({ fel: 'Det gick inte att hämta uppgifterna.' }, 503)
  }
}
