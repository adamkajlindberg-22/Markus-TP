import 'server-only'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { EGNA, HINK, laddaUpp, raderaFiler } from './hink.ts'
import { supabase } from './inloggning.ts'

const FILNAMN = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/

/** Bilder som mäklaren har laddat upp ligger i Supabase. Prototypens bilder ligger i public/. */
export async function hamtaFil(namn: string): Promise<Response | null> {
  if (!FILNAMN.test(namn)) return null
  const svar = await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/public/${HINK}/${namn}`, { cache: 'no-store' })
  if (svar.ok) return svar
  if (svar.status >= 500) throw new Error(`Bildlagringen svarade ${svar.status}`)
  return null
}

export async function lasBild(fil: string): Promise<Buffer> {
  if (!fil.startsWith(EGNA)) return readFile(join(process.cwd(), 'public', fil))
  const svar = await hamtaFil(fil.slice(EGNA.length))
  if (!svar) throw new Error(`Bilden finns inte: ${fil}`)
  return Buffer.from(await svar.arrayBuffer())
}

/** Med mäklarens egen inloggning, så att bildlagringens regler avgör vad som är tillåtet. */
export const laggUpp = async (hem: string, data: Buffer) => laddaUpp(await supabase(), hem, data)
export const taBortFiler = async (filer: string[]) => raderaFiler(await supabase(), filer)
