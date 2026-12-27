import type { NextConfig } from 'next'
import { BAS, TESTVERSION } from './lib/testversion.ts'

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
