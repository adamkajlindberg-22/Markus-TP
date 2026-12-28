import { connection } from 'next/server'
import { med } from '@/lib/databas.ts'
import { svara } from '@/lib/http.ts'
import { larma } from '@/lib/larm.ts'
import { slarPulsen } from '@/lib/puls-sql.ts'

/** För en tjänst som håller koll på att sidan är uppe. Svarar 503 om databasen är nere eller om jobben har slutat köras. */
export async function GET() {
  await connection()
  try {
    const jobb = await med(slarPulsen)
    return svara({ databas: true, jobb }, jobb ? 200 : 503)
  } catch (fel) {
    larma('Databasen svarar inte', fel)
    return svara({ databas: false, jobb: false }, 503)
  }
}
