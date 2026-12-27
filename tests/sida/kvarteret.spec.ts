import type { Page } from '@playwright/test'
import { HEM, expect, ga, test } from './stod.ts'

const HUSHEM = HEM.filter((h) => h.hus).length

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

const reglaget = (page: Page) => page.getByRole('slider', { name: 'Ljuset i kvarteret vid en annan tid' })
const ljuset = (page: Page) => page.locator('.kv').getAttribute('data-skede')

test('ljuset följer klockan i Täby och går att ändra med reglaget', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-27T11:00:00Z')
  await ga(page, '/kvarteret')
  await expect(page.locator('.dygn')).toContainText('Just nu, klockan 12.00, dag')
  await expect(page.locator('.dygn')).toContainText('går solen upp ungefär 8.47 och ner 14.51')
  await expect(page.locator('.kv')).toHaveCSS('background-color', 'rgb(228, 237, 245)')
  await expect(page.locator('.sol')).toHaveCount(1)

  await reglaget(page).fill('1380')
  await expect(page.locator('.dygn')).toContainText('Klockan 23.00, natt')
  await expect(page.locator('.kv')).toHaveCSS('background-color', 'rgb(21, 9, 16)')
  await expect(page.locator('.sol')).toHaveCount(0)
  await expect(reglaget(page)).toHaveAttribute('aria-valuetext', '23.00, natt')

  await reglaget(page).press('ArrowLeft')
  await expect(page.locator('.dygn')).toContainText('Klockan 22.50, natt')

  await page.getByRole('button', { name: 'Visa ljuset just nu' }).click()
  // Knappen försvinner, så fokus går tillbaka till reglaget.
  await expect(page.getByRole('slider', { name: 'Ljuset i kvarteret vid en annan tid' })).toBeFocused()
  await expect.poll(() => ljuset(page)).toBe('dag')
})

test('ett hem som är nytt sedan förra besöket tänds och nämns i text, men bara en gång', async ({ page }) => {
  await ga(page, '/kvarteret')
  await expect(page.locator('.nytt')).toHaveCount(0)
  const sedda = () => page.evaluate(() => JSON.parse(localStorage.getItem('lindhe-kvarter') ?? 'null') as string[] | null)
  await expect.poll(async () => (await sedda())?.length).toBe(HUSHEM)

  await page.evaluate(() => localStorage.setItem('lindhe-kvarter', JSON.stringify(JSON.parse(localStorage.getItem('lindhe-kvarter')!).filter((s: string) => s !== 'boulevarden-46'))))
  await page.reload()
  const fonstren = () => page.locator('.kv').evaluate((e) => getComputedStyle(e).getPropertyValue('--ljus-boulevarden-46'))
  await expect(page.locator('.nytt')).toContainText('Boulevarden 46')
  expect(await fonstren()).not.toBe('')
  await expect(page.locator('.map path.tands')).toHaveCount(1)
  expect(await fonstren()).toBe('')

  await page.reload()
  await expect.poll(() => ljuset(page)).toBeTruthy()
  await expect(page.locator('.nytt')).toHaveCount(0)
})

test('allt på kartan finns också som en lista', async ({ page }) => {
  await ga(page, '/kvarteret')
  await page.getByText('Visa husen som en lista').click()
  const lista = page.locator('details.utanf')
  await expect(lista.getByRole('link')).toHaveCount(HUSHEM)
  await expect(lista.getByRole('link', { name: /Boulevarden 46/ })).toBeVisible()
})
