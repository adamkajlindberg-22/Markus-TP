import { createClient } from '@supabase/supabase-js'

/** Bildlagringen med serverns egen nyckel. Bara för arbete där ingen är inloggad, som hämtningen och kommandona. */
export function serverklient() {
  const { SUPABASE_URL, SUPABASE_NYCKEL } = process.env
  if (!SUPABASE_URL || !SUPABASE_NYCKEL) throw new Error('SUPABASE_URL eller SUPABASE_NYCKEL saknas. Se .env.example.')
  return createClient(SUPABASE_URL, SUPABASE_NYCKEL, { auth: { persistSession: false, autoRefreshToken: false } })
}
