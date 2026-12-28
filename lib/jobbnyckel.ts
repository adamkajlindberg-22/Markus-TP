import { createHash, timingSafeEqual } from 'node:crypto'

const KORTAST = 16
const avtryck = (text: string) => createHash('sha256').update(text).digest()

/** Sant om anropet har samma nyckel som CRON_SECRET. Saknas nyckeln, eller är den lätt att gissa, är svaret alltid nej. */
export const rattNyckel = (huvud: string | null, nyckel = process.env.CRON_SECRET) =>
  nyckel !== undefined && nyckel.length >= KORTAST && huvud !== null && timingSafeEqual(avtryck(huvud), avtryck(`Bearer ${nyckel}`))
