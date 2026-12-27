import { SAJT_URL } from './sajt.ts'

export const KAKA = { path: '/', sameSite: 'lax', secure: SAJT_URL.startsWith('https:') } as const

/** Talar om för sidan vem som är inloggad. Ger ingen behörighet, den finns i de låsta kakorna. */
export const KONTOKAKA = 'konto'
