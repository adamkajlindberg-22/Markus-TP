import AxeBuilder from '@axe-core/playwright'
import { baraDator, expect, ga, medMinne, test } from './stod.ts'

test('utskriften samlar fakta, planritning och egna frågor', async ({ page }) => {
  await medMinne(page, { notes: { 'boulevarden-46': 'Hur låter det från gatan?\nNär byttes köket?' } })
  await ga(page, '/hem/boulevarden-46')
  await page.getByRole('link', { name: 'Skriv ut inför visningen' }).click()
  await expect(page).toHaveURL('/hem/boulevarden-46/skriv-ut')
  await expect(page.locator('h1')).toHaveText('Boulevarden 46')
  await expect(page.getByText('Månadsavgift', { exact: true })).toBeVisible()
  await expect(page.getByRole('img', { name: /planritning/i })).toBeVisible()
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/)

  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.utskrift .fragor')).toContainText('Hur låter det från gatan?')
  for (const dolt of ['.top', '.tabs-b', '.foot', '.utskrift button', '.utskrift textarea']) {
    for (const e of await page.locator(dolt).all()) await expect(e).toBeHidden()
  }
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
})

test('frågorna går att skriva direkt på utskriftssidan', async ({ page }, info) => {
  baraDator(info.project.name)
  await ga(page, '/hem/boulevarden-46/skriv-ut')
  await page.getByLabel('Dina frågor till visningen').fill('Finns det förråd?')
  await page.reload()
  await expect(page.getByLabel('Dina frågor till visningen')).toHaveValue('Finns det förråd?')
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
})

test('en utskrift av ett hem som inte finns är en vanlig sida som inte finns', async ({ page }, info) => {
  baraDator(info.project.name)
  expect((await page.goto('/hem/finns-inte/skriv-ut'))!.status()).toBe(404)
})

test('utan hem från Markus påstår sidan inget antal', async ({ page }) => {
  for (const adress of ['/', '/salja']) {
    await ga(page, adress)
    await expect(page.locator('main')).not.toContainText('22 hem i Täby Park')
  }
  await expect(page.getByRole('heading', { name: 'Berätta vad du söker' })).toBeVisible()
})
