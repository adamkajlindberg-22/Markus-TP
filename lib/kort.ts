import type { Hem, HemKort } from './typer.ts'

/** Tar bara med det som listor, karta och svep behöver, så att sidorna blir lätta att ladda. */
export const tillKort = (h: Hem): HemKort => ({
  slug: h.slug,
  titel: h.titel,
  tillagg: h.tillagg,
  gatuadress: h.gatuadress,
  omrade: h.omrade,
  status: h.status,
  boendeform: h.boendeform,
  pris: h.pris,
  franPris: h.franPris,
  rum: h.rum,
  boarea: h.boarea,
  tomt: h.tomt,
  avgift: h.avgift,
  egenskaper: h.egenskaper,
  annonslank: h.annonslank,
  bild: h.bild,
  bild2: h.foton[1] ?? null,
  hus: h.hus,
  ordning: h.ordning,
  kallordning: h.kallordning,
})
