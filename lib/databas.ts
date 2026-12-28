import 'server-only'
import { Pool, type PoolClient } from 'pg'
import { larma } from './larm.ts'

const delad = globalThis as typeof globalThis & { hempool?: Pool }

function pool() {
  if (!delad.hempool) {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) throw new Error('DATABASE_URL saknas. Se .env.example.')
    delad.hempool = new Pool({ connectionString, max: 5, connectionTimeoutMillis: 5000, query_timeout: 30_000 })
    // Utan lyssnare stoppar ett avbrott i en vilande koppling hela servern.
    delad.hempool.on('error', (fel) => larma('Databaskopplingen bröts', fel))
  }
  return delad.hempool
}

/** Lånar en koppling. Går något fel stängs den, så att nästa besökare aldrig får en halvfärdig. */
export async function med<T>(arbete: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await pool().connect()
  try {
    const svar = await arbete(db)
    db.release()
    return svar
  } catch (fel) {
    db.release(true)
    throw fel
  }
}
