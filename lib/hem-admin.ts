import 'server-only'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { med } from './databas.ts'
import { arUuid } from './http.ts'
import { adminHem } from './maklare-sql.ts'
import { kravMaklare } from './vakt.ts'

/** Hemmet i mäklarens vy. Läses en gång per sidvisning även när flera delar behöver det. */
export const hemForMaklaren = cache(async (id: string) => {
  const vem = await kravMaklare()
  const hem = arUuid(id) ? await med((db) => adminHem(db, vem, id)) : null
  if (!hem) notFound()
  return hem
})
