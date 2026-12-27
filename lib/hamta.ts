import { createClient } from '@supabase/supabase-js'
import { med } from './databas.ts'
import { forminska } from './forminska.ts'
import { Hamtfel } from './hamtning.ts'
import { korHamtning } from './hamtning-sql.ts'
import { laddaUpp, raderaFiler } from './hink.ts'
import { hamtaSida, lasHemmen, lasKallbild } from './maklarringen.ts'
import { mejlaHamtfel } from './post.ts'

/** Kortare än HOGST_TID i hamtning-sql.ts, så att en långsam hämtning alltid är slut innan nästa får börja. */
const LANGST = 8 * 60 * 1000

/** Hämtar hemmen från Markus sida hos Mäklarringen. Ingen är inloggad här, så servern använder sin egen nyckel. */
export function hamtaHem() {
  const { SUPABASE_URL, SUPABASE_NYCKEL } = process.env
  if (!SUPABASE_URL || !SUPABASE_NYCKEL) throw new Error('SUPABASE_URL eller SUPABASE_NYCKEL saknas. Se .env.example.')
  const klient = createClient(SUPABASE_URL, SUPABASE_NYCKEL, { auth: { persistSession: false, autoRefreshToken: false } })
  const slut = Date.now() + LANGST
  const iTid = () => {
    if (Date.now() > slut) throw new Hamtfel('Hämtningen tog för lång tid.')
  }
  return korHamtning(med, {
    hamta: () =>
      lasHemmen((url) => {
        iTid()
        return hamtaSida(url)
      }),
    async spara(hem, url) {
      iTid()
      const original = await lasKallbild(url)
      const bild = original && (await forminska(original))
      return bild && { fil: await laddaUpp(klient, hem, bild.data), bredd: bild.bredd, hojd: bild.hojd }
    },
    taBort: (filer) => raderaFiler(klient, filer),
    varna: mejlaHamtfel,
  })
}
