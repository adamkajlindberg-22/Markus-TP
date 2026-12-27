import 'server-only'
import { revalidateTag } from 'next/cache'
import { after } from 'next/server'

/** Längre än det tar att läsa hemmen och rita en sida. */
const STRAX = 1000

/**
 * Låter besökarna se en ändring direkt. En sida som höll på att ritas när ändringen sparades kan bli klar efteråt
 * och lägga tillbaka det gamla. Därför kastas det sparade en gång till strax därpå.
 */
export function visaAndringen() {
  const kasta = () => revalidateTag('hem', { expire: 0 })
  kasta()
  after(async () => {
    await new Promise((klart) => setTimeout(klart, STRAX))
    kasta()
  })
}
