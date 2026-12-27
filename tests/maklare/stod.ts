import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import type { Browser, BrowserContext, Page } from '@playwright/test'
import { Client } from 'pg'
import sharp from 'sharp'
import { gorTillAgent } from '../../lib/agent-sql.ts'
import { expect, ga, loggaIn, mejlen, nyAvsandare, nyEpost, redo, test as bas } from '../sida/stod.ts'

export { expect, ga, mejlen, nyEpost, redo }

type Kakor = Awaited<ReturnType<BrowserContext['storageState']>>

/** Ett hem som testet äger. Titeln är unik, så att testerna kan köras samtidigt. */
export type Testhem = { id: string; titel: string; slug: string }

export type Verktyg = {
  db: Client
  api: (data: object) => Promise<{ status: number; id?: string; fel?: string; falt?: Record<string, string> }>
  /** Lägger till ett hem direkt, för de tester som handlar om något annat än att lägga till. */
  nyttHem: (falt?: object) => Promise<Testhem>
  /** Tar med ett hem i städningen. */
  stada: (id: string) => void
  /** En sida för någon som inte är mäklare. */
  besokare: () => Promise<Page>
  /** Samma mäklare på en annan enhet, med en egen lagring. */
  annanEnhet: () => Promise<Page>
}

/** En ändring syns oftast direkt, men kan dröja en sekund om en besökare laddade sidan samtidigt. */
export const synsForBesokaren = () => new Promise((klart) => setTimeout(klart, 1300))

export const test = bas.extend<{ v: Verktyg }, { inloggad: Kakor }>({
  inloggad: [
    async ({ browser }: { browser: Browser }, use) => {
      const sida = await browser.newContext({ baseURL: 'http://127.0.0.1:3100', extraHTTPHeaders: nyAvsandare(), locale: 'sv-SE' })
      const page = await sida.newPage()
      const epost = nyEpost()
      await loggaIn(page, epost)
      const db = await koppla()
      expect(await gorTillAgent(db, epost)).toBe(true)
      await db.end()
      const kakor = await sida.storageState()
      await sida.close()
      await use(kakor)
    },
    { scope: 'worker' },
  ],
  storageState: async ({ inloggad }, use) => use(inloggad),
  v: async ({ page, browser, contextOptions }, use) => {
    const db = await koppla()
    const hem: string[] = []
    const andra: BrowserContext[] = []
    const api: Verktyg['api'] = async (data) => {
      const svar = await page.request.post('/api/admin', { data })
      if ('gor' in data && data.gor === 'publicera') await synsForBesokaren()
      return { status: svar.status(), ...(await svar.json()) }
    }
    await use({
      db,
      api,
      stada: (id) => hem.push(id),
      nyttHem: async (falt) => {
        const titel = `Testgatan ${randomUUID().slice(0, 8)}`
        const { id } = await api({ gor: 'nytt', titel, omrade: 'Täby Park', boendeform: 'Bostadsrätt', status: 'salu' })
        hem.push(id!)
        if (falt) expect((await api({ gor: 'spara', id, falt })).status).toBe(200)
        const { rows } = await db.query('select slug from listings where id = $1', [id])
        return { id: id!, titel, slug: rows[0].slug }
      },
      besokare: async () => {
        const c = await browser.newContext({ ...contextOptions, storageState: undefined, extraHTTPHeaders: nyAvsandare() })
        andra.push(c)
        return c.newPage()
      },
      annanEnhet: async () => {
        const { cookies } = await page.context().storageState()
        const c = await browser.newContext({ ...contextOptions, storageState: { cookies, origins: [] }, extraHTTPHeaders: nyAvsandare() })
        andra.push(c)
        return c.newPage()
      },
    })
    for (const c of andra) await c.close()
    // Hemmen döljs genom sidan, så att besökarnas listor uppdateras innan nästa test.
    for (const id of hem) {
      await db.query('delete from leads where listing_id = $1', [id])
      await db.query('delete from saved_listings where listing_id = $1', [id])
      await db.query('update listings set kall_id = null where id = $1', [id])
      await api({ gor: 'publicera', id, pa: false })
      await api({ gor: 'radera', id })
    }
    await db.end()
  },
})

async function koppla() {
  const db = new Client({ connectionString: process.env.DATABASE_URL ?? 'postgresql://postgres@127.0.0.1:54329/markus' })
  await db.connect()
  return db
}

/** Ett foto från en telefon, med uppgift om var det togs. */
export const telefonfoto = async (namn: string, farg: string, bredd = 2600, hojd = 1800) => ({
  name: namn,
  mimeType: 'image/jpeg',
  buffer: await sharp({ create: { width: bredd, height: hojd, channels: 3, background: farg } })
    .withExif({ IFD0: { Make: 'Telefon' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '59/1 26/1 0/1' } })
    .jpeg()
    .toBuffer(),
})

/** Laddar upp bilder och väntar tills alla syns i listan. */
export async function laddaUpp(page: Page, filer: Awaited<ReturnType<typeof telefonfoto>>[]) {
  const fore = await page.locator('.bilder li').count()
  await page.locator('input[type=file]').setInputFiles(filer)
  await expect(page.locator('.bilder li')).toHaveCount(fore + filer.length, { timeout: 15_000 })
}

/** Nyckeln i den inloggades kakor, så att testet kan prata direkt med Supabase förbi sidan. */
export async function direkt(c: BrowserContext) {
  const delar = (await c.cookies()).filter((k) => /^sb-.*-auth-token(\.\d+)?$/.test(k.name)).sort((a, b) => a.name.localeCompare(b.name))
  const varde = decodeURIComponent(delar.map((k) => k.value).join('')).replace(/^base64-/, '')
  const { access_token } = JSON.parse(Buffer.from(varde, 'base64url').toString())
  return createClient('http://127.0.0.1:54321', 'publik', {
    global: { headers: { Authorization: `Bearer ${access_token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/** En dag i framtiden i formatet som datumfältet vill ha. */
export const omDagar = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)

export const loggaInSomVanlig = (page: Page) => loggaIn(page, nyEpost())
