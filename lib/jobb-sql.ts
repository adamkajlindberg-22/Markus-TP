import type { Koppling } from './hem-sql.ts'
import { larma } from './larm.ts'
import { slaPuls } from './puls-sql.ts'

type Med = <T>(arbete: (db: Koppling) => Promise<T>) => Promise<T>
/** Texten som larmas om jobbet misslyckas, och själva jobbet. */
export type Jobb = [vadHande: string, jobb: () => Promise<void>]

/**
 * Kör alla jobb en gång. Ett som misslyckas stoppar inte de andra, men då sparas inget livstecken. Fortsätter det
 * att misslyckas blir hälsokontrollen röd, så att det märks även utan felrapporter.
 */
export async function korAlla(med: Med, alla: Jobb[]): Promise<{ misslyckade: number }> {
  let misslyckade = 0
  await Promise.all(alla.map(async ([vadHande, jobb]) => {
    try {
      await jobb()
    } catch (fel) {
      misslyckade++
      await larma(vadHande, fel)
    }
  }))
  if (!misslyckade) await med(slaPuls).catch((fel) => larma('Jobbens livstecken gick inte att spara', fel))
  return { misslyckade }
}
