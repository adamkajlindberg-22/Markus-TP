/** Skatteverkets sida om försäljning av bostad, där reglerna nedan är hämtade. */
export const SKATTEVERKET = 'https://www.skatteverket.se/privat/fastigheterochbostad/forsaljningavbostad/raknautvinstforlustochskatt.4.233f91f71260075abe8800033595.html'

type Underlag = {
  pris: number | null
  kopt: number | null
  forbattringar?: number | null
  /** Arvode och andra utgifter för själva försäljningen. */
  kostnader?: number | null
  lan?: number | null
}

export type Saljkalkyl = {
  /** Negativ vid förlust. */
  vinst: number
  skatt: number
  /** Negativ när priset inte täcker lånet. */
  kvar: number
}

/**
 * Vad som blir kvar efter en försäljning. 22/30 av vinsten på en privatbostad beskattas med 30 procent, alltså
 * 22 procent av vinsten. Arvode och förbättringar får dras av. Kontrollerat mot Skatteverket i december 2026.
 */
export function raknaForsaljning({ pris, kopt, forbattringar, kostnader, lan }: Underlag): Saljkalkyl | null {
  if (!pris || !kopt) return null
  const vinst = pris - (kostnader ?? 0) - kopt - (forbattringar ?? 0)
  const skatt = (Math.max(0, vinst) * 22) / 100
  return { vinst, skatt, kvar: pris - (kostnader ?? 0) - (lan ?? 0) - skatt }
}
