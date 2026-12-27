import type { Page } from '@playwright/test'
import { TOMT, tillUrl } from '../../lib/filter.ts'
import { baraDator, expect, ga, loggaIn, medMinne, nyEpost, synkat, test } from './stod.ts'

const mejl = (page: Page) => page.getByRole('region', { name: 'Mejl om nya hem' })

test('utan inloggning går det inte att bevaka, och sidan säger varför', async ({ page }) => {
  await medMinne(page, { searches: [{ a: 'Täby Park' }] })
  await ga(page, '/konto')
  await expect(mejl(page)).toContainText('Logga in')
  await expect(mejl(page).getByRole('checkbox')).toHaveCount(0)
})

test('bevakningen är av från början, går att slå på och finns på nästa enhet', async ({ page, browser }, info) => {
  baraDator(info.project.name)
  const epost = nyEpost()
  await loggaIn(page, epost)
  await ga(page, `/hem?${tillUrl({ ...TOMT, a: 'Täby Park', r: '3' })}`)
  await page.getByRole('button', { name: 'Spara sökningen' }).click()
  await ga(page, '/konto')
  const val = mejl(page).getByRole('checkbox', { name: 'Täby Park, 3 rum' })
  await expect(val).not.toBeChecked()
  await val.click()
  await expect(val).toBeChecked()
  await synkat(page)
  await page.reload()
  await expect(val).toBeChecked()

  const annan = await (await browser.newContext({ baseURL: 'http://127.0.0.1:3100' })).newPage()
  await loggaIn(annan, epost, 2)
  const dar = mejl(annan).getByRole('checkbox', { name: 'Täby Park, 3 rum' })
  await expect(dar).toBeChecked()
  await dar.click()
  await expect(dar).not.toBeChecked()
  await annan.context().close()
})

test('smaken går att bevaka, och sidan berättar när den behöver fler gillade hem', async ({ page }, info) => {
  baraDator(info.project.name)
  await loggaIn(page, nyEpost())
  const val = mejl(page).getByRole('checkbox', { name: /Hem som liknar dem jag har gillat/ })
  await val.click()
  await expect(val).toBeChecked()
  await expect(mejl(page)).toContainText('Svep och gilla minst tre hem först')
})

test('en avregistreringslänk som inte finns säger det', async ({ page }) => {
  await ga(page, '/avregistrera?n=99999999-0000-4000-8000-000000000000')
  await expect(page.locator('h1')).toHaveText('Länken fungerar inte')
})

test('ingen kan slå på mejl utan att vara inloggad', async ({ request }, info) => {
  baraDator(info.project.name)
  expect((await request.post('/api/bevakning', { data: { smak: true, pa: true } })).status()).toBe(401)
  expect((await request.get('/api/avregistrera?n=99999999-0000-4000-8000-000000000000')).status()).toBe(405)
})
