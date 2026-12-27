import { expect, test } from './stod.ts'

// Dagens mobiler har så skarpa skärmar att de ber om de största bilderna.
test.use({ deviceScaleFactor: 3 })

test('startsidan hämtar bara det mobilen behöver för första vyn', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'gäller mobilen')
  const hamtat = new Map<string, number>()
  page.on('response', async (svar) => {
    const adress = decodeURIComponent(svar.url())
    if (adress.includes('/bilder/')) hamtat.set(adress, (await svar.body().catch(() => Buffer.alloc(0))).length)
  })
  await page.goto('/', { waitUntil: 'networkidle' })

  const start = [...hamtat].filter(([adress]) => adress.includes('taby-park-skymning')).map(([, vikt]) => vikt)
  expect(start).toHaveLength(1)
  expect(start[0]).toBeLessThan(80_000)
  expect([...hamtat.keys()].filter((adress) => adress.includes('kvarteret.svg'))).toEqual([])

  await page.locator('.map').scrollIntoViewIfNeeded()
  await expect.poll(() => [...hamtat.keys()].some((adress) => adress.includes('kvarteret.svg'))).toBe(true)
})
