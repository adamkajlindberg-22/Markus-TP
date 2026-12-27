import { randomUUID } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'

/** Platsen i Supabase där uppladdade bilder ligger, och adressen de har på sidan. */
export const HINK = 'hem'
export const EGNA = '/bilder/egna/'

export async function laddaUpp({ storage }: Pick<SupabaseClient, 'storage'>, hem: string, data: Buffer): Promise<string> {
  const namn = `${hem}/${randomUUID()}.webp`
  const { error } = await storage.from(HINK).upload(namn, data, { contentType: 'image/webp', cacheControl: '31536000' })
  if (error) throw error
  return EGNA + namn
}

/** Tar bort uppladdade filer. Misslyckas det blir filen liggande, men den syns inte på sidan. */
export async function raderaFiler({ storage }: Pick<SupabaseClient, 'storage'>, filer: string[]) {
  const namn = filer.filter((f) => f.startsWith(EGNA)).map((f) => f.slice(EGNA.length))
  if (!namn.length) return
  const { error } = await storage.from(HINK).remove(namn)
  if (error) console.error('Bildfiler gick inte att ta bort', namn, error)
}
