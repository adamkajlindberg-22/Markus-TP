import 'server-only'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { supabase } from './inloggning.ts'

const HINK = 'hem'
const EGNA = '/bilder/egna/'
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

/** Laddar upp med mäklarens egen inloggning, så att bildlagringens regler avgör om det är tillåtet. */
export async function laggUpp(hem: string, data: Buffer): Promise<string> {
  const namn = `${hem}/${randomUUID()}.webp`
  const { error } = await (await supabase()).storage.from(HINK).upload(namn, data, { contentType: 'image/webp', cacheControl: '31536000' })
  if (error) throw error
  return EGNA + namn
}

/** Tar bort uppladdade filer. Misslyckas det blir filen liggande, men den syns inte på sidan. */
export async function taBortFiler(filer: string[]) {
  const namn = filer.filter((f) => f.startsWith(EGNA)).map((f) => f.slice(EGNA.length))
  if (!namn.length) return
  const { error } = await (await supabase()).storage.from(HINK).remove(namn)
  if (error) console.error('Bildfiler gick inte att ta bort', namn, error)
}
