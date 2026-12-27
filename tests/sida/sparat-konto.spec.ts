import { expect, ga, medMinne, minnet, slat, test } from './stod.ts'

test('ett tomt Sparat säger vad man kan göra', async ({ page }) => {
  await ga(page, '/sparat')
  await expect(page.getByText('Du har inte sparat något hem ännu.')).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: 'Svep bland hemmen' })).toBeVisible()
})

test('två hem går att jämföra, med pris per kvadratmeter', async ({ page }) => {
  await medMinne(page, { saved: ['stationsvagen-12', 'boulevarden-27', 'boulevarden-51', 'parkallen-13'] })
  await ga(page, '/sparat')
  const kryss = page.getByRole('checkbox', { name: 'Jämför' })
  await kryss.nth(0).check()
  await expect(page.locator('.cmp')).toHaveCount(0)
  await kryss.nth(1).check()
  const rad = page.locator('.cmp tr', { hasText: 'Pris per m²' })
  expect((await rad.locator('td').allTextContents()).map(slat)).toEqual(['64 038 kr', 'Ej angivet'])
  await kryss.nth(2).check()
  await kryss.nth(3).click()
  await expect(kryss.nth(3)).not.toBeChecked()
  await expect(page.getByText('Du kan jämföra tre hem åt gången')).toBeVisible()
})

test('ett hem går att ta bort från Sparat', async ({ page }) => {
  await medMinne(page, { saved: ['stationsvagen-12', 'boulevarden-51'] })
  await ga(page, '/sparat')
  await page.getByRole('button', { name: /Ta bort/ }).first().click()
  await expect(page.locator('.sl')).toHaveCount(1)
})

test('kontot visar hem som passar och varför', async ({ page }) => {
  await ga(page, '/konto')
  await page.getByLabel('Namn').fill('Eva Test')
  await page.getByLabel('Minst antal rum').selectOption('3')
  await page.getByLabel('Uteplats').check()
  await page.getByRole('button', { name: 'Spara önskemålen' }).click()
  await expect(page.locator('h1')).toHaveText('Hej Eva')
  await expect(page.getByRole('heading', { name: 'Hem som passar' })).toBeVisible()
  await expect(page.locator('.acc')).toContainText('Stämmer: minst 3 rum, uteplats')
  expect((await minnet(page)).prof).toMatchObject({ name: 'Eva Test', rmin: '3', feats: ['Uteplats'] })
  await page.reload()
  await expect(page.locator('h1')).toHaveText('Hej Eva')
  await expect(page.getByLabel('Namn')).toHaveValue('Eva Test')
})

test('allt raderas först efter en bekräftelse', async ({ page }) => {
  await medMinne(page, { saved: ['boulevarden-51'], prof: { name: 'Eva', feats: [] } })
  await ga(page, '/konto')
  await page.getByRole('button', { name: 'Radera allt sparat' }).click()
  expect((await minnet(page)).saved).toHaveLength(1)
  await expect(page.getByText('Du är inte inloggad.')).toBeVisible()
  await page.getByRole('button', { name: 'Tryck igen för att radera allt' }).click()
  await expect(page.locator('h1')).toHaveText('Mitt konto')
  const m = await minnet(page)
  expect([m.saved, m.prof]).toEqual([[], null])
})

test('fokus ligger kvar på knappen när önskemålen sparas', async ({ page }) => {
  await ga(page, '/konto')
  await page.getByLabel('Namn').fill('Eva Test')
  for (const namn of ['Spara önskemålen', 'Spara ändringar']) {
    await page.getByRole('button', { name: namn }).click()
    await expect(page.getByRole('button', { name: 'Spara ändringar' })).toBeFocused()
  }
})
