/** Källan som licensen CC BY-SA 4.0 kräver när illustrationen av Täby Park visas utanför sidan. */
export const ILLUSTRATION_KALLA = 'AI-bearbetad efter foto av Wafflelover2025, CC BY-SA 4.0'
export const ILLUSTRATION = '/bilder/hem/taby-park-hogst-upp/1.webp'

/** Bara den bilden har en annan fotograf. Andra hems bilder kommer från Mäklarringen. */
export const bildkalla = (fil: string | undefined) => (fil === ILLUSTRATION ? ILLUSTRATION_KALLA : undefined)
