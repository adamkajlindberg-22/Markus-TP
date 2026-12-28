import { bevakningar } from '@/lib/bevakning-sql.ts'
import { med } from '@/lib/databas.ts'
import { flytta, spara } from '@/lib/konto-sql.ts'
import { lasAndringar, lasKontominne } from '@/lib/konto.ts'
import { lasJson, svara } from '@/lib/http.ts'
import { kontotFinnsInte, kravInloggning, markeraInloggad, saknarAnvandare } from '@/lib/inloggning.ts'
import { larma } from '@/lib/larm.ts'
import { arAgent } from '@/lib/maklare-sql.ts'

/** Sparar det som ändrats och svarar med allt på kontot. Med `flytta` läggs hela webbläsarens minne till. */
export async function POST(req: Request) {
  const data = await lasJson(req)
  if (data instanceof Response) return data
  const vem = await kravInloggning()
  if (vem instanceof Response) return vem
  // En flik kan vara kvar från när någon annan var inloggad. Dess ändringar hör inte hit.
  if (data.id !== vem.id) {
    await markeraInloggad(vem.id) // Så att sidan vet vem det är till nästa gång.
    return svara({ fel: 'Någon annan är inloggad.' }, 409)
  }

  const lista = lasAndringar(data.andringar ?? [])
  if (!lista) return svara({ fel: 'Fel format.' }, 400)
  try {
    const svar = data.flytta
      ? await med((db) => flytta(db, vem.id, lasKontominne(data.flytta)))
      : { minne: await med((db) => spara(db, vem.id, lista)), behollKontots: false }
    await markeraInloggad(vem.id)
    // Bara så att kontosidan kan visa en länk. Behörigheten prövas på nytt i /admin.
    return svara({ ...vem, ...svar, maklare: await med((db) => arAgent(db, vem.id)), bevakar: await med((db) => bevakningar(db, vem.id)), utskick: process.env.SKICKA_BEVAKNINGAR === 'ja' })
  } catch (fel) {
    if (saknarAnvandare(fel)) return kontotFinnsInte()
    larma('Kontot gick inte att spara', fel)
    return svara({ fel: 'Det gick inte att spara.' }, 503)
  }
}
