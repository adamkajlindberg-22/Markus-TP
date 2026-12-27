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

test('nålarna täcker inte varandra', async ({ page }) => {
  await ga(page, '/kvarteret')
  const nalar = await page.locator('.pin').evaluateAll((alla) =>
    alla.map((n) => {
      const { left, right, top, bottom } = n.getBoundingClientRect()
      return { text: n.textContent, left, right, top, bottom }
    }),
  )
  const krockar = nalar.flatMap((a, i) =>
    nalar
      .slice(i + 1)
      .filter((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
      .map((b) => `${a.text} och ${b.text}`),
  )
  expect(krockar).toEqual([])
})

test('varje nål sitter vid sitt hus', async ({ page }) => {
  await ga(page, '/kvarteret')
  const nalar = page.locator('.pin')
  const antal = await nalar.count()
  expect(antal).toBeGreaterThan(0)
  for (let i = 0; i < antal; i++) {
    await nalar.nth(i).click()
    const avstand = await page.evaluate(() => {
      const nal = document.querySelector('.pin[aria-pressed=true]')!.getBoundingClientRect()
      const hus = document.querySelector('.map path.on')!.getBoundingClientRect()
      const x = nal.left + nal.width / 2
      return {
        isidled: Math.max(hus.left - x, x - hus.right, 0),
        uppat: Math.max(hus.top - nal.bottom, nal.top - hus.bottom, 0),
      }
    })
    const text = await nalar.nth(i).textContent()
    expect(avstand.isidled, `${text} i sidled`).toBeLessThan(12)
    expect(avstand.uppat, `${text} i höjdled`).toBeLessThan(12)
  }
})
