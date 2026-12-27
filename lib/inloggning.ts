import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { cookies, headers } from 'next/headers'
import { isIP } from 'node:net'
import { avsandare, svara } from './http.ts'
import { SAJT_URL } from './sajt.ts'

/** Talar om för sidan vem som är inloggad. Ger ingen behörighet, den finns i de låsta kakorna. */
const KONTOKAKA = 'konto'
const KAKA = { path: '/', sameSite: 'lax', secure: SAJT_URL.startsWith('https:') } as const
const ETT_AR = 365 * 24 * 60 * 60

/** All inloggning går via servern, så sidans skript kommer aldrig åt nycklarna i kakorna. */
export async function inloggningstjanst() {
  const { SUPABASE_URL, SUPABASE_NYCKEL } = process.env
  if (!SUPABASE_URL || !SUPABASE_NYCKEL) throw new Error('SUPABASE_URL eller SUPABASE_NYCKEL saknas. Se .env.example.')
  const [kakor, h] = await Promise.all([cookies(), headers()])
  const ip = avsandare(h)
  return createServerClient(SUPABASE_URL, SUPABASE_NYCKEL, {
    cookieOptions: { ...KAKA, httpOnly: true },
    cookies: {
      getAll: () => kakor.getAll(),
      setAll: (nya) => nya.forEach(({ name, value, options }) => kakor.set(name, value, options)),
    },
    // Annars räknar Supabase alla besökare som en och samma avsändare, eftersom anropen kommer härifrån.
    global: { headers: isIP(ip) ? { 'sb-forwarded-for': ip } : {} },
  }).auth
}

export const markeraInloggad = async (id: string) =>
  (await cookies()).set(KONTOKAKA, id, { ...KAKA, maxAge: ETT_AR })

export async function glomInloggning() {
  const kakor = await cookies()
  for (const { name } of kakor.getAll()) if (name.startsWith('sb-') || name === KONTOKAKA) kakor.delete(name)
}

export type Inloggad = { id: string; epost: string }

/** Den inloggade, eller ett färdigt svar när ingen är det. */
export async function kravInloggning(): Promise<Inloggad | Response> {
  const { data, error } = await (await inloggningstjanst()).getClaims()
  if (data) return { id: data.claims.sub, epost: data.claims.email ?? '' }
  if (!error) return utloggad()
  if (error.code === 'user_not_found') return kontotFinnsInte()
  // Bara ett tydligt nej loggar ut. Strular tjänsten, eller är den överbelastad, är besökaren kvar.
  if (error.status && error.status >= 400 && error.status < 500 && error.status !== 429) return utloggad()
  console.error('Inloggningstjänsten svarar inte som den ska', error)
  return svara({ fel: 'Kontot går inte att nå just nu.' }, 503)
}

async function utloggad() {
  await glomInloggning()
  return svara({ fel: 'Du är inte inloggad.' }, 401)
}

export async function kontotFinnsInte() {
  await glomInloggning()
  return svara({ fel: 'Kontot är raderat.' }, 410)
}

/** Sant när databasen säger att användaren är borta, till exempel raderad från en annan enhet. */
export const saknarAnvandare = (fel: unknown) =>
  typeof fel === 'object' && fel !== null && 'code' in fel && fel.code === '23503' &&
  'constraint' in fel && fel.constraint === 'profiles_id_fkey'
