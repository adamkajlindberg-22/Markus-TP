/**
 * Prototypen hade alla vyer på en adress med #. Sådana länkar leder hit.
 * Avsnitt som finns kvar på startsidan (#kvarteret, #salja, #om) behöver ingen ny adress.
 */
export function nyAdress(hash: string): string | null {
  let h: string
  try {
    h = decodeURIComponent(hash.replace(/^#/, ''))
  } catch {
    return null
  }
  if (h.startsWith('hem-') && h.length > 4) return `/hem/${encodeURIComponent(h.slice(4))}`
  return ['svep', 'sparat', 'konto'].includes(h) ? `/${h}` : null
}
