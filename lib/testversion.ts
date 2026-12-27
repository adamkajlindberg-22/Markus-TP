/**
 * Testversionen är en kopia av sidan som går att lägga på GitHub Pages för genomgång. Där finns ingen server,
 * så inloggning, formulär och mäklarens vy fungerar inte. Byggs med `npm run testversion`.
 */
export const TESTVERSION = process.env.NEXT_PUBLIC_TESTVERSION === 'ja'

/** Mappen på webbplatsen där sidan ligger. Next lägger själv till den i länkar, men inte i bilder. */
export const BAS = process.env.NEXT_PUBLIC_BAS ?? ''
