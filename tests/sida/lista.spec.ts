import { expect, ga, minnet, slat, test } from './stod.ts'

test('flikarna visar rätt antal och filtrerar', async ({ page }) => {
  await ga(page, '/hem')
  await expect(page.locator('.seg button')).toHaveText(['Alla (19)', 'Till salu (4)', 'Snart till salu (12)', 'Nyproduktion (3)'])
  await expect(page.locator('.card')).toHaveCount(19)
  await page.getByRole('button', { name: 'Till salu (4)', exact: true }).click()
  await expect(page.locator('.card')).toHaveCount(4)
  await expect(page).toHaveURL('/hem?status=salu')
})

test('prisfiltret säger att hem utan pris är dolda', async ({ page }) => {
  await ga(page, '/hem?status=salu')
  await page.getByRole('combobox', { name: 'Högsta pris' }).selectOption('2000000')
  await expect(page.locator('#hits')).toHaveText('1 hem. Hem utan angivet pris visas inte när du filtrerar på pris.')
})

test('en delad adress visar samma urval redan från servern', async ({ request }) => {
  const html = await (await request.get('/hem?omrade=Löttingelund')).text()
  expect(html.match(/<article/g)).toHaveLength(2)
})

test('ingen träff leder vidare till Markus', async ({ page }) => {
  await ga(page, '/hem')
  await page.getByLabel('Sök adress eller område').fill('zzz')
  await expect(page.getByText('Inget hem passar just nu')).toBeVisible()
  await page.getByRole('button', { name: 'Beskriv vad du söker' }).click()
  await expect(page.getByRole('dialog')).toContainText('Beskriv vad du söker')
  await page.getByRole('button', { name: 'Stäng' }).click()
  await page.locator('.empty').getByRole('button', { name: 'Rensa filter' }).click()
  await expect(page.locator('.card')).toHaveCount(19)
  await expect(page).toHaveURL('/hem')
})

test('sorteringen lägger lägsta pris först', async ({ page }) => {
  await ga(page, '/hem')
  await page.getByRole('combobox', { name: 'Sortera' }).selectOption({ label: 'Lägsta pris' })
  await expect(page.locator('.card h2').first()).toHaveText('Toftesta By, lott 39')
  await expect(page).toHaveURL('/hem?sortera=lagsta-pris')
})

test('tillbaka från ett hem ger samma filter och samma plats i listan', async ({ page }) => {
  await ga(page, '/hem?status=snart')
  const kort = page.locator('.card').nth(8)
  await kort.scrollIntoViewIfNeeded()
  const fore = await page.evaluate(() => scrollY)
  expect(fore).toBeGreaterThan(300)
  await kort.getByRole('link').click()
  await expect(page).toHaveURL(/\/hem\/.+/)
  await page.getByRole('link', { name: 'Alla hem' }).click()
  await expect(page).toHaveURL('/hem?status=snart')
  await expect(page.locator('.card')).toHaveCount(12)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(fore - 120)
})

test('Alla hem fungerar även när besökaren kom direkt till hemmet', async ({ page }) => {
  await ga(page, '/hem/boulevarden-51')
  await page.getByRole('link', { name: 'Alla hem' }).click()
  await expect(page).toHaveURL('/hem')
  await expect(page.locator('.card')).toHaveCount(19)
})

test('menyvalet Hem till salu nollställer ett filter', async ({ page, isMobile }) => {
  await ga(page, '/hem?status=salu')
  await expect(page.locator('.card')).toHaveCount(4)
  await page.getByRole('navigation', { name: isMobile ? 'Snabbmeny' : 'Huvudmeny' }).getByRole('link').first().click()
  await expect(page.locator('.card')).toHaveCount(19)
  await expect(page.getByRole('button', { name: 'Alla (19)' })).toHaveAttribute('aria-pressed', 'true')
})

test('hjärtat sparar hemmet och räknaren följer med', async ({ page }) => {
  await ga(page, '/hem')
  const hjarta = page.getByRole('button', { name: 'Spara Boulevarden 21, fyran' })
  await hjarta.click()
  await expect(hjarta).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.cnt:visible')).toHaveText('1')
  await expect(page.getByRole('status').getByText('Hemmet är sparat')).toBeVisible()
  expect((await minnet(page)).saved).toEqual(['boulevarden-21-fyra'])
})

test('en sparad sökning går att köra igen från kontot', async ({ page }) => {
  await ga(page, '/hem?omrade=Täby+Park&rum=1')
  const antal = await page.locator('.card').count()
  await page.getByRole('button', { name: 'Spara sökningen' }).click()
  await ga(page, '/konto')
  const rad = page.locator('.ss')
  expect(slat(await rad.textContent())).toContain(`${antal} hem`)
  await rad.getByRole('link', { name: 'Täby Park, 1 rum' }).click()
  await expect(page).toHaveURL('/hem?omrade=T%C3%A4by+Park&rum=1')
  await expect(page.locator('.card')).toHaveCount(antal)
})
