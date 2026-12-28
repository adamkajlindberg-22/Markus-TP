import { randomUUID } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { larma } from './larm.ts'

/** Platsen i Supabase där uppladdade bilder ligger, och adressen de har på sidan. */
export const HINK = 'hem'
export const EGNA = '/bilder/egna/'

export async function laddaUpp({ storage }: Pick<SupabaseClient, 'storage'>, hem: string, data: Buffer): Promise<string> {
  const forsok = async () => {
    const namn = `${hem}/${randomUUID()}.webp`
    const { error } = await storage.from(HINK).upload(namn, data, { contentType: 'image/webp', cacheControl: '31536000' })
    return { namn, error: error as (Error & { status?: number }) | null }
  }
  let svar = await forsok()
  // Ett tillfälligt fel provas en gång till. Ett nej, till exempel för att behörigheten saknas, blir inget annat av det.
  if (svar.error && !(svar.error.status && svar.error.status < 500)) svar = await forsok()
  if (svar.error) throw svar.error
  return EGNA + svar.namn
}

/** Tar bort uppladdade filer. Misslyckas det blir filen liggande, men den syns inte på sidan. */
export async function raderaFiler({ storage }: Pick<SupabaseClient, 'storage'>, filer: string[]) {
  const namn = filer.filter((f) => f.startsWith(EGNA)).map((f) => f.slice(EGNA.length))
  if (!namn.length) return
  const { error } = await storage.from(HINK).remove(namn)
  if (error) larma('Bildfiler gick inte att ta bort', error)
}

/** Bilderna som säkerhetskopian läser och lägger tillbaka, med samma namn som förut. */
export const bildlager = ({ storage }: Pick<SupabaseClient, 'storage'>) => ({
  async hamta(namn: string): Promise<Buffer | null> {
    const { data, error } = await storage.from(HINK).download(namn)
    if (data) return Buffer.from(await data.arrayBuffer())
    if ((error as { status?: number }).status === 404 || /not found/i.test(error.message)) return null
    throw error
  },
  async lagg(namn: string, data: Buffer): Promise<void> {
    const { error } = await storage.from(HINK).upload(namn, data, { contentType: 'image/webp', cacheControl: '31536000', upsert: true })
    if (error) throw error
  },
})
