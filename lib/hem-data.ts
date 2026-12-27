import 'server-only'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { Pool } from 'pg'
import { lasHem, lasHus, type Koppling } from './hem-sql.ts'

const delad = globalThis as typeof globalThis & { hempool?: Pool }

function pool() {
  if (!delad.hempool) {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) throw new Error('DATABASE_URL saknas. Se .env.example.')
    delad.hempool = new Pool({ connectionString, max: 3, connectionTimeoutMillis: 5000 })
    // Utan lyssnare stoppar ett avbrott i en vilande koppling hela servern.
    delad.hempool.on('error', (fel) => console.error('Databaskopplingen bröts', fel))
  }
  return delad.hempool
}

async function med<T>(las: (db: Koppling) => Promise<T>): Promise<T> {
  const db = await pool().connect()
  try {
    const svar = await las(db)
    db.release()
    return svar
  } catch (fel) {
    db.release(true)
    throw fel
  }
}

/** Uppgifterna hämtas om var femte minut. Svarar inte databasen visas de senaste som gick att läsa. */
const FRISKT = { revalidate: 300, tags: ['hem'] }

/** Alla publicerade hem i Markus urval. */
export const allaHem = cache(unstable_cache(() => med(lasHem), ['hem'], FRISKT))
export const allaHus = cache(unstable_cache(() => med(lasHus), ['hus'], FRISKT))

export const hemmet = async (slug: string) => (await allaHem()).find((h) => h.slug === slug)

/** Senaste dagen då något hem stämdes av mot Mäklarringen. */
export const senastSynkad = async () => (await allaHem()).map((h) => h.synkad).sort().at(-1) ?? null
