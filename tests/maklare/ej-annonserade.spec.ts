import { randomUUID } from 'node:crypto'
import { slat } from '../sida/stod.ts'
import { expect, ga, synsForBesokaren, test } from './stod.ts'

test('Markus lägger in ett hem som inte annonseras, och besökaren ser bara område, storlek och prisnivå', async ({ page, v }) => {
  const eget = `Hemliga gatan ${randomUUID().slice(0, 8)}`
  // Området är unikt för testet, eftersom flera tester delar på startsidan.
  const omrade = `Provby ${randomUUID().replace(/[^a-f]/g, '').slice(0, 6)}x`
  await ga(page, '/admin')
  await page.getByRole('link', { name: 'Hem som inte annonseras' }).click()
  await page.getByLabel('Eget namn').fill(eget)
  await page.getByLabel('Område').fill('Täljö ringväg 47')
  await page.getByLabel('Boendeform').selectOption('Villa')
  await page.getByLabel('Rum', { exact: true }).fill('5')
  await page.getByLabel('Boarea, m²').fill('142')
  await page.getByLabel('Ungefärligt pris, kr').fill('7 850 000')
  await page.getByLabel('Visa för besökare').check()
  await page.getByRole('button', { name: 'Spara hemmet' }).click()
  await expect(page.getByText('Skriv bara området, inte adressen. Det här syns för besökare.')).toBeVisible()
  await expect(page.getByLabel('Område')).toBeFocused()
  await page.getByLabel('Område').fill(omrade)
  await page.getByRole('button', { name: 'Spara hemmet' }).click()
  await expect(page.getByText('Kryssa i att säljaren har godkänt, annars kan hemmet inte visas.')).toBeVisible()
  await page.getByLabel(/Säljaren har godkänt/).check()
  await page.getByRole('button', { name: 'Spara hemmet' }).click()
  const rad = page.getByRole('listitem').filter({ hasText: eget })
  await expect(rad).toContainText('Syns för besökare')
  await synsForBesokaren()

  const eva = await v.besokare()
  for (const adress of ['/', '/salja']) {
    await ga(eva, adress)
    const text = slat(await eva.locator('.und').textContent())
    expect(text).toContain(`Villa i ${omrade}, 5 rum, 142 m², 7,5 till 8 miljoner kr`)
    expect(text).toMatch(/hem som inte annonseras/)
    const kod = await (await eva.request.get(adress)).text()
    for (const hemligt of [eget, '7850000', '7 850 000']) expect(kod).not.toContain(hemligt)
  }

  await rad.getByRole('button', { name: /Ändra/ }).click()
  await page.getByLabel('Visa för besökare').uncheck()
  await page.getByRole('button', { name: 'Spara hemmet' }).click()
  await expect(rad).toContainText('Syns inte')
  await synsForBesokaren()
  await ga(eva, '/salja')
  await expect(eva.locator('main')).not.toContainText(omrade)

  await rad.getByRole('button', { name: /Ta bort/ }).click()
  await rad.getByRole('button', { name: /Tryck igen/ }).click()
  await expect(rad).toHaveCount(0)
})

test('en utloggad kan inte lägga in ett hem som inte annonseras', async ({ v }) => {
  const eva = await v.besokare()
  expect((await eva.request.post('/api/admin', { data: { gor: 'dolt', omrade: 'Täljö', boendeform: 'Villa' } })).status()).toBe(401)
})
