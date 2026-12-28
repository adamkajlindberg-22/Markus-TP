import { korJobben } from '@/lib/bevaka.ts'
import { svara } from '@/lib/http.ts'
import { rattNyckel } from '@/lib/jobbnyckel.ts'

/** En hämtning från Mäklarringen kan ta flera minuter. Längre än LANGST i lib/hamta.ts. */
export const maxDuration = 600

/** Anropas var femte minut av schemat i vercel.json. För alla andra finns inte adressen. */
export async function GET(req: Request) {
  if (!rattNyckel(req.headers.get('authorization'))) return svara({ fel: 'Sidan finns inte.' }, 404)
  const { misslyckade } = await korJobben()
  return svara({ misslyckade }, misslyckade ? 500 : 200)
}
