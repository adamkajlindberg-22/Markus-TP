/** Sidans egen adress, utan snedstreck på slutet. */
export const SAJT_URL = (process.env.SAJT_URL || 'http://localhost:3000').replace(/\/$/, '')

/** Sidan syns inte i sökmotorer förrän någon aktivt har godkänt det. */
export const INDEXERA = process.env.TILLAT_INDEXERING === 'ja'
