import 'server-only'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { med } from './databas.ts'
import { svara } from './http.ts'
import { inloggningstjanst, kravInloggning, tydligtNej } from './inloggning.ts'
import { arAgent } from './maklare-sql.ts'

/** Mäklarens id, eller null för alla andra. Strular inloggningen visas ett fel i stället för "Sidan finns inte". */
const maklaren = cache(async (): Promise<string | null> => {
  const { data, error } = await (await inloggningstjanst()).getClaims()
  if (!data) {
    if (error && !tydligtNej(error)) throw error
    return null
  }
  const id = data.claims.sub
  return (await med((db) => arAgent(db, id))) ? id : null
})

/** För sidorna under /admin. Alla utom mäklaren får "Sidan finns inte". */
export async function kravMaklare(): Promise<string> {
  const id = await maklaren()
  if (!id) notFound()
  return id
}

/** För anropen från /admin. Svarar likadant oavsett om adressen finns, så länge man inte är mäklare. */
export async function kravMaklareApi(): Promise<string | Response> {
  const vem = await kravInloggning()
  if (vem instanceof Response) return vem
  return (await med((db) => arAgent(db, vem.id))) ? vem.id : svara({ fel: 'Sidan finns inte.' }, 404)
}
