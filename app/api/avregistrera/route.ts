import { avregistrera } from '@/lib/bevakning-sql.ts'
import { med } from '@/lib/databas.ts'
import { arUuid, svara } from '@/lib/http.ts'
import { larma } from '@/lib/larm.ts'

/**
 * Stänger av mejl om nya hem. Anropas av avregistreringssidan och av mejlprogram med egen avregistreringsknapp
 * (RFC 8058). Bara POST gör något, så att program som öppnar länkar i förväg inte avregistrerar någon.
 */
export async function POST(req: Request) {
  const nyckel = new URL(req.url).searchParams.get('n')
  try {
    if (!arUuid(nyckel) || !(await med((db) => avregistrera(db, nyckel)))) return svara({ fel: 'Länken fungerar inte.' }, 404)
  } catch (fel) {
    larma('Avregistreringen gick inte att spara', fel)
    return svara({ fel: 'Det gick inte att stänga av mejlen just nu.' }, 503)
  }
  // Ett vanligt formulär kommer från någon som har stängt av skript i webbläsaren.
  if (req.headers.get('accept')?.includes('text/html')) return new Response('Du får inga fler mejl om nya hem.', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  return svara({})
}
