import { expect, ga, medMinne, minnet, slat, test } from './stod.ts'

test('fakta, planritning, annonslänk och liknande hem finns på sidan', async ({ page }) => {
  await ga(page, '/hem/stationsvagen-12')
  const fakta = slat(await page.locator('.fact').textContent())
  for (const bit of ['Bostadsrätt', 'Roslags Näsby', '78 m²', '4 995 000 kr', '5 534 kr per månad']) expect(fakta).toContain(bit)
  await expect(page.getByRole('img', { name: 'Planritning för Stationsvägen 12' })).toBeAttached()
  await expect(page.getByRole('link', { name: 'Läs hela annonsen hos Mäklarringen' })).toHaveAttribute('href', /maklarringen\.se.*stationsvagen-12/)
  await expect(page.locator('.sec .card')).toHaveCount(3)
})

test('kalkylen räknar som prototypen och följer reglagen', async ({ page }) => {
  await ga(page, '/hem/stationsvagen-12')
  const k = page.locator('.calc')
  await expect(k.locator('.res b')).toHaveText(/20\s246\skr per månad/)
  await k.getByLabel(/Kontantinsats/).fill('50')
  await expect(k).toContainText('Inget krav vid den här insatsen')
  await k.getByLabel(/^Pris/).fill('1000000')
  await expect(k.getByLabel(/^Pris/)).toHaveValue(/1\s000\s000/)
})

test('kalkylen hittar inte på ett pris när annonsen saknar det', async ({ page }) => {
  await ga(page, '/hem/boulevarden-27')
  const k = page.locator('.calc')
  await expect(k.getByLabel(/^Pris/)).toHaveValue('')
  await expect(k.locator('.res')).toContainText('Fyll i ett pris')
  await expect(k).not.toContainText('per månad')
  await k.getByLabel(/^Pris/).fill('3000000')
  await expect(k.locator('.res b')).toContainText('per månad')
})

test('kolonilotten och projektet har ingen bolånekalkyl, hyrköpet har en förklaring', async ({ page }) => {
  for (const slug of ['toftesta-by-39', 'brf-lottingelund-1']) {
    await page.goto(`/hem/${slug}`)
    await expect(page.locator('.calc')).toHaveCount(0)
  }
  await page.goto('/hem/taljo-ringvag-47')
  await expect(page.locator('.calc')).toContainText('Hyrköp')
})

test('AI-bilder är märkta på hemmen där Mäklarringen anger det', async ({ page }) => {
  for (const [slug, text] of [
    ['taby-park-hogst-upp', 'Bilden är en AI-bearbetad illustration av området, inte av lägenheten.'],
    ['boulevarden-21-tva', 'Bilderna på köket, balkongen och vardagsrummet är digitalt inredda med AI.'],
    ['parkallen-3-van-2', 'Bilden på köket i kvällsljus är bearbetad med AI.'],
  ] as const) {
    await page.goto(`/hem/${slug}`)
    await expect(page.getByText(text)).toBeVisible()
  }
})

test('anteckningen sparas och syns på Sparat', async ({ page }) => {
  await ga(page, '/hem/boulevarden-51')
  await page.getByLabel('Anteckningar om Boulevarden 51').fill('Fråga om förråd')
  await page.locator('.box').getByRole('button', { name: 'Spara hemmet' }).click()
  await ga(page, '/sparat')
  await expect(page.getByLabel('Anteckning om Boulevarden 51')).toHaveValue('Fråga om förråd')
  expect((await minnet(page)).notes['boulevarden-51']).toBe('Fråga om förråd')
})

test('bildspelet går att bläddra med knapparna', async ({ page }) => {
  await ga(page, '/hem/boulevarden-21-fyra')
  const nasta = page.getByRole('button', { name: 'Nästa bild' })
  const forra = page.getByRole('button', { name: 'Föregående bild' })
  await expect(forra).toBeDisabled()
  await nasta.click()
  await expect(forra).toBeEnabled()
})

test('Visa i kvarteret öppnar kartan med rätt hus valt', async ({ page }) => {
  await ga(page, '/hem/parkallen-13')
  await page.getByRole('link', { name: 'Visa i kvarteret' }).click()
  await expect(page).toHaveURL('/kvarteret?hem=parkallen-13')
  await expect(page.locator('.side h2')).toHaveText('Parkallén 3 och Parkallén 13')
})
