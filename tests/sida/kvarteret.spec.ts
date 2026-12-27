import { expect, ga, test } from './stod.ts'

test('nio hus lyser och ett klick visar hemmen i huset', async ({ page }) => {
  await ga(page, '/kvarteret')
  await expect(page.locator('.pin')).toHaveCount(9)
  await expect(page.locator('.side .mini')).toHaveCount(3)
  await page.getByRole('button', { name: 'Vinnarcirkeln 15, 1 hem' }).click()
  await expect(page.locator('.side h2')).toHaveText('Vinnarcirkeln 15')
  await expect(page.locator('.side')).toContainText('Läget är ungefärligt.')
  await expect(page.getByRole('button', { name: 'Vinnarcirkeln 15, 1 hem' })).toHaveAttribute('aria-pressed', 'true')
})

test('alla nio hus går att välja med tangentbordet', async ({ page }) => {
  await ga(page, '/kvarteret')
  for (const nal of await page.locator('.pin').all()) {
    await nal.focus()
    await page.keyboard.press('Enter')
    await expect(nal).toHaveAttribute('aria-pressed', 'true')
  }
})

test('varje hem går att nå från kartsidan', async ({ page }) => {
  await ga(page, '/kvarteret')
  const lankar = new Set<string>()
  const samla = async () => {
    for (const a of await page.locator('.kv a[href^="/hem/"]').all()) lankar.add((await a.getAttribute('href'))!)
  }
  for (const nal of await page.locator('.pin').all()) {
    await nal.click()
    await samla()
  }
  expect(lankar.size).toBe(19)
  await expect(page.locator('.osm')).toContainText('OpenStreetMap')
})
