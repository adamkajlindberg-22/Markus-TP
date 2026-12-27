import { HEM, expect, ga, slat, test } from './stod.ts'
import { namn } from '../../lib/format.ts'

const SIDOR = ['/', '/hem', '/kvarteret', '/svep', '/salja', '/om', '/sparat', '/konto', '/hem/boulevarden-21-fyra', '/hem/finns-inte']

for (const adress of SIDOR) {
  test(`${adress} har en rubrik och går inte att rulla i sidled`, async ({ page }) => {
    await ga(page, adress)
    await expect(page.locator('h1')).toHaveCount(1)
    const [sida, fonster] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth])
    expect(sida).toBeLessThanOrEqual(fonster)
  })
}

test('alla 19 hem öppnas direkt via sin adress', async ({ page }) => {
  for (const h of HEM) {
    const svar = await page.goto(`/hem/${h.slug}`)
    expect(svar?.status(), h.slug).toBe(200)
    await expect(page.locator('h1')).toHaveText(h.titel)
    await expect(page).toHaveTitle(`${namn(h)}, ${h.omrade} | Markus Lindhé`)
  }
})

test('ett okänt hem ger 404 och en väg vidare', async ({ page }) => {
  const svar = await ga(page, '/hem/finns-inte')
  expect(svar?.status()).toBe(404)
  await expect(page.getByRole('main').getByRole('link', { name: 'Se alla hem' })).toBeVisible()
})

test('startsidan visar alla avsnitt från prototypen', async ({ page }) => {
  await ga(page, '/')
  await expect(page.locator('h1')).toHaveText('Hitta hem i Täby med någon som växt upp här')
  for (const rubrik of ['Hem till salu', 'Där det lyser finns ett hem till salu', 'Svep fram din smak', 'Fundera på att sälja?', 'Uppvuxen i Täby, mäklare i Täby', 'Så säger säljarna']) {
    await expect(page.getByRole('heading', { name: rubrik, exact: true })).toBeVisible()
  }
  expect(slat(await page.locator('.hero p').first().textContent())).toContain('Just nu har han 19 hem')
  await expect(page.locator('.rev blockquote')).toHaveCount(5)
  await expect(page.locator('.om')).toContainText('hämtade 27 december 2026')
  await expect(page.locator('.foot')).toContainText('kontrollerades 27 december 2026')
})

test('inget påstående om flest sålda bostäder finns kvar', async ({ page }) => {
  for (const adress of ['/', '/om', '/salja']) {
    await page.goto(adress)
    await expect(page.locator('body')).not.toContainText(/flest sålda/i)
  }
})

test('menyn leder till sidornas egna adresser', async ({ page, isMobile }) => {
  await ga(page, '/')
  const meny = page.getByRole('navigation', { name: isMobile ? 'Snabbmeny' : 'Huvudmeny' })
  await meny.getByRole('link', { name: 'Kvarteret' }).click()
  await expect(page).toHaveURL('/kvarteret')
  await expect(page.locator('h1')).toHaveText('Där det lyser finns ett hem till salu')
})
