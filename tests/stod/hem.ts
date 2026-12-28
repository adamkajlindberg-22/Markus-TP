import { readFileSync } from 'node:fs'
import type { HemKort } from '../../lib/typer.ts'

type Rad = Record<string, any>

/** De 19 riktiga hemmen ur data/hem.json, i samma form som sidan får dem från databasen. */
export const HEM: HemKort[] = (
  JSON.parse(readFileSync(new URL('../../data/hem.json', import.meta.url), 'utf8')).hem as Rad[]
)
  .map((h): HemKort => ({
    slug: h.slug,
    titel: h.titel,
    tillagg: h.tillagg,
    gatuadress: h.gatuadress,
    omrade: h.omrade,
    status: h.status,
    boendeform: h.boendeform,
    pris: h.pris,
    franPris: h.fran_pris,
    rum: h.rum,
    boarea: h.boarea,
    tomt: h.tomt,
    avgift: h.avgift,
    egenskaper: h.egenskaper,
    annonslank: h.annonslank,
    bild: h.bilder[0] ?? null,
    bild2: h.bilder[1] ?? null,
    hus: h.hus,
    ordning: h.ordning,
    kallordning: h.kallordning,
  }))
  .sort((a, b) => a.ordning - b.ordning)

export const hem = (slug: string): HemKort => {
  const h = HEM.find((x) => x.slug === slug)
  if (!h) throw new Error(`Testet frågar efter ett hem som inte finns: ${slug}`)
  return h
}

/** Ett påhittat hem för gränsfall. */
export const pahittat = (delar: Partial<HemKort>): HemKort => ({
  slug: 'test',
  titel: 'Testgatan 1',
  tillagg: null,
  gatuadress: 'Testgatan 1',
  omrade: 'Täby Park',
  status: 'salu',
  boendeform: 'Bostadsrätt',
  pris: null,
  franPris: false,
  rum: null,
  boarea: null,
  tomt: null,
  avgift: null,
  egenskaper: [],
  annonslank: 'https://example.com',
  bild: null,
  bild2: null,
  hus: null,
  ordning: 1,
  kallordning: 1,
  ...delar,
})
