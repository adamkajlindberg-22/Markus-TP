import type { Falt } from '@/lib/anmalan.ts'

type Paborjat = {
  falt: Record<Exclude<Falt, 'samtycke'> | 'webbplats', string> & { samtycke: boolean }
  /** Det senaste försöket. Samma innehåll skickas om med samma id, så att det aldrig blir två anmälningar. */
  forsok: { id: string; innehall: string; /** Id på försöken innan, som det här rättar. */ rattar: string[] } | null
}

/** Det som är ifyllt men inte skickat, så att en stängd ruta inte tar med sig texten. Försvinner när sidan laddas om. */
export const paborjade = new Map<string, Paborjat>()
