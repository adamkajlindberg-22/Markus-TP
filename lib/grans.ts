import { createHmac } from 'node:crypto'
import type { Koppling } from './hem-sql.ts'

/**
 * Sant om avsändaren får försöka igen. Avsändaren sparas som ett kontrollvärde som inte går att
 * räkna baklänges utan databasens adress, där lösenordet ingår. Fönstret får vara högst ett dygn.
 */
export async function innanforGransen(db: Koppling, vad: string, vem: string, hogst: number, fonster: string): Promise<boolean> {
  const nyckel = createHmac('sha256', process.env.DATABASE_URL ?? '').update(`${vad} ${vem.toLowerCase()}`).digest('base64url')
  const { rows } = await db.query('select intern.prova($1, $2, $3::interval) as ok', [nyckel, hogst, fonster])
  return rows[0].ok
}

/**
 * Felrapporter från webbläsare. Gränsen per avsändare hindrar att en enda person tystar alla andra, och taket för alla
 * tillsammans att någon gör slut på utrymmet hos tjänsten som tar emot dem.
 */
export const farRapportera = async (db: Koppling, avsandare: string): Promise<boolean> =>
  (await innanforGransen(db, 'fel', avsandare, 5, '1 day')) && innanforGransen(db, 'fel', 'alla', 100, '1 day')
