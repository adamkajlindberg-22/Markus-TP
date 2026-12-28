import type { NextConfig } from 'next'
import { SAJT_URL } from './lib/sajt.ts'
import { BAS, TESTVERSION } from './lib/testversion.ts'

const krypterad = SAJT_URL.startsWith('https:')

/**
 * Webbläsaren får bara hämta från sidans egen adress. Next skriver små skript direkt i sidan, och de kan inte få en egen
 * nyckel när sidorna är ritade i förväg. Därför är skript i sidan tillåtna, men aldrig skript från andra adresser.
 */
const INNEHALL = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(krypterad ? ['upgrade-insecure-requests'] : []),
].join('; ')

const config: NextConfig = {
  poweredByHeader: false,
  // Annonsbilderna är redan komprimerade, så de sparas om med lite högre kvalitet än standard.
  images: { qualities: [82] },
  headers: async () => [
    {
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        // Under utveckling behöver Next köra och ladda om kod på sätt som reglerna annars stoppar.
        ...(process.env.NODE_ENV === 'production' ? [{ key: 'Content-Security-Policy', value: INNEHALL }] : []),
        ...(krypterad ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }] : []),
      ],
    },
  ],
}

const testversion: NextConfig = {
  output: 'export',
  basePath: BAS,
  trailingSlash: true,
  images: { loader: 'custom', loaderFile: './lib/testversion-bild.ts', qualities: [82] },
  // Kopian byggs i en undermapp och använder paketen i mappen ovanför.
  turbopack: { root: process.env.PROJEKTROT },
}

export default TESTVERSION ? testversion : config
