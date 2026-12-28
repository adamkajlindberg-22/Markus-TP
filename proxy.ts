import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { KAKA } from './lib/kaka.ts'
import { larma } from './lib/larm.ts'

/** Förnyar mäklarens inloggning innan en sida under /admin visas, eftersom sidorna själva inte kan skriva kakor. */
export async function proxy(req: NextRequest) {
  let svar = NextResponse.next({ request: req })
  const { SUPABASE_URL, SUPABASE_NYCKEL } = process.env
  if (!SUPABASE_URL || !SUPABASE_NYCKEL || !req.cookies.getAll().some(({ name }) => name.startsWith('sb-'))) return svar
  const { auth } = createServerClient(SUPABASE_URL, SUPABASE_NYCKEL, {
    cookieOptions: { ...KAKA, httpOnly: true },
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (nya, huvuden) => {
        nya.forEach(({ name, value }) => req.cookies.set(name, value))
        svar = NextResponse.next({ request: req })
        nya.forEach(({ name, value, options }) => svar.cookies.set(name, value, options))
        Object.entries(huvuden).forEach(([k, v]) => svar.headers.set(k, v))
      },
    },
  })
  try {
    await auth.getSession()
  } catch (fel) {
    larma('Inloggningen gick inte att förnya', fel)
  }
  return svar
}

export const config = { matcher: '/admin/:path*' }
