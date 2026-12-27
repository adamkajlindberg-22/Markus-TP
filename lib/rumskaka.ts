import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { KAKA } from './kaka.ts'

/** Skiljer två webbläsare i ett sveprum åt. Den säger inget om vem det är och sätts först när någon går med. */
const NAMN = 'sveprum'
const TRETTIOETT_DAGAR = 31 * 24 * 60 * 60

/** Databasen får bara ett kontrollvärde, så att ingen med insyn där kan låtsas vara någon i rummet. */
const kontroll = (kaka: string) => createHash('sha256').update(kaka).digest('base64url')

export async function rumsnyckel(): Promise<string | null> {
  const kaka = (await cookies()).get(NAMN)?.value
  return kaka ? kontroll(kaka) : null
}

/** Nyckeln för den som skapar eller går med i ett rum. Kakan räcker lite längre än rummet. */
export async function minRumsnyckel(): Promise<string> {
  const kakor = await cookies()
  const kaka = kakor.get(NAMN)?.value ?? randomBytes(32).toString('base64url')
  kakor.set(NAMN, kaka, { ...KAKA, httpOnly: true, maxAge: TRETTIOETT_DAGAR })
  return kontroll(kaka)
}
