import 'server-only'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { med } from './databas.ts'
import { doldaHem } from './ej-annonserade-sql.ts'
import { tillSalu } from './format.ts'
import { lasHem, lasHus } from './hem-sql.ts'

/** Uppgifterna hämtas om var femte minut. Svarar inte databasen visas de senaste som gick att läsa. */
const FRISKT = { revalidate: 300, tags: ['hem'] }

/** Alla publicerade hem i Markus urval, även sålda. */
export const allaHem = cache(unstable_cache(() => med(lasHem), ['hem'], FRISKT))
export const allaHus = cache(unstable_cache(() => med(lasHus), ['hus'], FRISKT))

/** Hem som inte annonseras, men som säljaren har godkänt att vi nämner. */
export const allaDolda = cache(unstable_cache(() => med(doldaHem), ['dolda'], FRISKT))

export const hemTillSalu = async () => (await allaHem()).filter(tillSalu)

export const hemmet = async (slug: string) => (await allaHem()).find((h) => h.slug === slug)

/** Senaste dagen då något hem stämdes av mot Mäklarringen. */
export const senastSynkad = async () => (await allaHem()).filter((h) => h.annonslank).map((h) => h.synkad).sort().at(-1) ?? null
