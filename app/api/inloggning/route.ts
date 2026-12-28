import type { AuthError } from '@supabase/supabase-js'
import { arEpost } from '@/lib/anmalan.ts'
import { med } from '@/lib/databas.ts'
import { innanforGransen } from '@/lib/grans.ts'
import { avsandare, lasJson, svara } from '@/lib/http.ts'
import { glomInloggning, inloggningstjanst, markeraInloggad } from '@/lib/inloggning.ts'
import { larma } from '@/lib/larm.ts'

const VANTA = 'Det har blivit många försök. Vänta en timme och försök igen.'
const STRUL = 'Det gick inte just nu. Försök igen om en stund.'

/** Prövar gränserna i tur och ordning: vad, vem och högst antal i timmen. */
const inomAlla = (granser: [string, string, number][]) =>
  med(async (db) => {
    for (const [vad, vem, hogst] of granser) if (!(await innanforGransen(db, vad, vem, hogst, '1 hour'))) return false
    return true
  })

function tolka(fel: AuthError, text: string) {
  if (fel.code === 'over_email_send_rate_limit' || fel.code === 'over_request_rate_limit') {
    return svara({ fel: 'Vi har nyss skickat ett mejl. Vänta en minut och försök igen.' }, 429)
  }
  if (fel.status && fel.status >= 400 && fel.status < 500) return svara({ fel: text }, 400)
  larma('Inloggningstjänsten svarade med ett fel', fel)
  return svara({ fel: STRUL }, 503)
}

/** Tar emot `{ epost }` för ett nytt mejl, och `{ epost, kod }` eller `{ epost, lank }` för att logga in. */
export async function POST(req: Request) {
  const data = await lasJson(req)
  if (data instanceof Response) return data
  const text = (k: string) => (typeof data[k] === 'string' ? data[k].trim() : '')
  const [epost, kod, lank, ip] = [text('epost').toLowerCase(), text('kod').replace(/\s/g, ''), text('lank'), avsandare(req.headers)]

  try {
    const tjanst = await inloggningstjanst()
    if (!arEpost(epost)) {
      return svara({ fel: lank ? 'Länken är inte hel.' : 'Mejladressen ser inte rätt ut. Den ska se ut som namn@exempel.se.' }, 400)
    }
    if (!lank && !kod) {
      if (!(await inomAlla([['mejl-ip', ip, 20], ['mejl', epost, 5]]))) return svara({ fel: VANTA }, 429)
      const { error } = await tjanst.signInWithOtp({ email: epost })
      return error ? tolka(error, 'Mejladressen går inte att använda. Kontrollera att den är rätt skriven.') : svara({})
    }
    const granser: [string, string, number][] = lank ? [['lank-ip', ip, 30]] : [['kod-ip', ip, 30], ['kod', epost, 10]]
    if (!(await inomAlla(granser))) return svara({ fel: VANTA }, 429)
    const { data: svar, error } = await tjanst.verifyOtp(
      lank ? { token_hash: lank, type: 'email' } : { email: epost, token: kod, type: 'email' },
    )
    if (error) {
      return tolka(
        error,
        lank
          ? 'Länken har gått ut eller redan använts.'
          : 'Koden stämmer inte eller har gått ut. Kontrollera siffrorna eller skicka ett nytt mejl.',
      )
    }
    if (!svar.user) throw new Error('Inloggningen gav ingen användare')
    // Sidan visar vems konto länken gäller innan något flyttas dit. Därför måste adressen stämma, annars
    // skulle någon kunna skicka en länk till sitt eget konto och få en annans anteckningar.
    if (svar.user.email?.toLowerCase() !== epost) {
      await tjanst.signOut({ scope: 'local' })
      await glomInloggning()
      return svara({ fel: 'Länken hör till en annan mejladress.' }, 400)
    }
    await markeraInloggad(svar.user.id)
    return svara({})
  } catch (fel) {
    larma('Inloggningen misslyckades', fel)
    return svara({ fel: STRUL }, 503)
  }
}

/** Loggar ut den här webbläsaren. Andra enheter är fortfarande inloggade. */
export async function DELETE() {
  try {
    const { error } = await (await inloggningstjanst()).signOut({ scope: 'local' })
    if (error) larma('Utloggningen nådde inte inloggningstjänsten', error)
  } finally {
    await glomInloggning()
  }
  return svara({})
}
