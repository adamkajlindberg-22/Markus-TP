import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import type { ReactNode } from 'react'
import { Fot } from '@/components/Fot'
import { Huvud, InteISvep } from '@/components/Huvud'
import { SajtProvider } from '@/components/Sajt'
import { Testrad } from '@/components/Testrad'
import { allaHem, senastSynkad } from '@/lib/hem-data.ts'
import { tillKort } from '@/lib/kort.ts'
import { INDEXERA, SAJT_URL } from '@/lib/sajt.ts'
import { TESTVERSION } from '@/lib/testversion.ts'
import './globals.css'

const hedvig = localFont({ src: './typsnitt/hedvig-letters-serif.woff2', weight: '400', variable: '--font-hedvig' })
const hanken = localFont({ src: './typsnitt/hanken-grotesk.woff2', weight: '100 900', variable: '--font-hanken' })

export const metadata: Metadata = {
  metadataBase: new URL(SAJT_URL),
  title: { default: 'Markus Lindhé, mäklare i Täby', template: '%s | Markus Lindhé' },
  description:
    'Hem till salu i Täby Park, Roslags Näsby, Löttingelund och Täljö med fastighetsmäklare Markus Lindhé på Mäklarringen.',
  openGraph: { type: 'website', locale: 'sv_SE', siteName: 'Markus Lindhé' },
  robots: INDEXERA ? undefined : { index: false, follow: false },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = { themeColor: '#5b1a2e' }

export default async function Layout({ children }: { children: ReactNode }) {
  const [hem, kontrollerad] = await Promise.all([allaHem(), senastSynkad()])
  return (
    <html lang="sv" className={`${hedvig.variable} ${hanken.variable}`} data-scroll-behavior="smooth">
      <body>
        <a className="sr hoppa" href="#innehall">
          Hoppa till innehållet
        </a>
        {TESTVERSION && <Testrad />}
        <SajtProvider hem={hem.map(tillKort)}>
          <Huvud />
          <main id="innehall" tabIndex={-1}>
            {children}
          </main>
          <InteISvep>
            <Fot kontrollerad={kontrollerad} />
          </InteISvep>
        </SajtProvider>
      </body>
    </html>
  )
}
