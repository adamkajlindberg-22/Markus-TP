import type { MetadataRoute } from 'next'
import { INDEXERA, SAJT_URL } from '@/lib/sajt.ts'

/**
 * Före lansering står noindex på varje sida. Robotarna måste få läsa sidorna för att se det,
 * och för att en delad länk ska få bild och rubrik, så de stängs inte ute här.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/' },
    ...(INDEXERA && { sitemap: `${SAJT_URL}/sitemap.xml` }),
  }
}
