import type { Browser, Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { baraDator, expect, ga, mejlen, minnet, nyAvsandare, nyEpost, test, HEM } from './stod.ts'

const overst = '.sw:not([aria-hidden])'
const gilla = (page: Page) => page.getByRole('button', { name: 'Gillar', exact: true }).click()
const nej = (page: Page) => page.getByRole('button', { name: 'Inte för mig' }).click()
const traffar = (page: Page) => page.getByRole('region', { name: 'Ni gillar båda' })
const framme = (page: Page, antal: number) => expect(page.getByText(`Du har svept ${antal} av 19 hem`)).toBeVisible()

async function nyttRum(page: Page) {
  await ga(page, '/svep')
  await page.getByRole('button', { name: 'Svep tillsammans med någon' }).click()
  await expect(page).toHaveURL(/\/svep\/[a-z0-9]{12}$/)
  return new URL(page.url()).pathname
}

/** En helt egen webbläsare, som den andra personens telefon. */
async function annanTelefon(browser: Browser, adress: string) {
  const sammanhang = await browser.newContext({ baseURL: 'http://127.0.0.1:3100', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, extraHTTPHeaders: nyAvsandare() })
  const page = await sammanhang.newPage()
  await ga(page, adress)
  return page
}

async function gaMed(page: Page) {
  await page.getByRole('button', { name: 'Gå med och svep' }).click()
  await expect(page.locator(overst)).toBeVisible()
}

test('två webbläsare i samma rum får en gemensam träff utan att ladda om', async ({ page, browser }) => {
  const adress = await nyttRum(page)
  await expect(page.getByText('Väntar på att någon ska gå med')).toBeVisible()
  await gilla(page)
  await framme(page, 1)

  const du = await annanTelefon(browser, adress)
  await gaMed(du)
  await expect(page.getByText('Ni är två i rummet')).toBeVisible()
  await expect(traffar(du)).toContainText('Inga ännu')
  await gilla(du)
  for (const p of [du, page]) await expect(traffar(p).getByRole('link', { name: /Boulevarden 21, fyran/ })).toBeVisible()
  await du.context().close()
})

test('den andras nej syns aldrig, varken på sidan eller i det som skickas', async ({ page, browser }, info) => {
  baraDator(info.project.name)
  const adress = await nyttRum(page)
  const du = await annanTelefon(browser, adress)
  await gaMed(du)
  await expect(page.getByText('Ni är två i rummet')).toBeVisible()
  const fore = await (await page.request.get(`/api${adress}`)).json()
  await nej(du)
  await framme(du, 1)
  await gilla(du)
  await framme(du, 2)
  expect(await (await page.request.get(`/api${adress}`)).json()).toEqual(fore)
  await gilla(page)
  await framme(page, 1)
  await expect(traffar(page)).toContainText('Inga ännu')
  await du.context().close()
})

test('en tredje person kommer inte in och får veta varför', async ({ page, browser }, info) => {
  baraDator(info.project.name)
  const adress = await nyttRum(page)
  const du = await annanTelefon(browser, adress)
  await gaMed(du)
  const tredje = await annanTelefon(browser, adress)
  await expect(tredje.locator('h1')).toHaveText('Rummet är fullt')
  await expect(tredje.getByRole('button', { name: 'Skapa ett eget rum' })).toBeVisible()
  await tredje.context().close()
  await du.context().close()
})

test('att bara öppna länken tar ingen plats', async ({ page, browser, request }, info) => {
  baraDator(info.project.name)
  const adress = await nyttRum(page)
  expect((await request.get(adress)).status()).toBe(200)
  const du = await annanTelefon(browser, adress)
  await expect(du.locator('h1')).toHaveText('Svep tillsammans')
  await du.reload()
  await expect(page.getByText('Väntar på att någon ska gå med')).toBeVisible()
  await du.context().close()
})

test('svepen ligger kvar efter omladdning, går att ångra och rör inte det egna sparade', async ({ page }) => {
  await nyttRum(page)
  await gilla(page)
  await framme(page, 1)
  await nej(page)
  await framme(page, 2)
  await page.getByRole('button', { name: 'Ångra senaste svepet' }).click()
  await framme(page, 1)
  await expect.poll(async () => Object.keys((await (await page.request.get(`/api${new URL(page.url()).pathname}`)).json()).rum.mina).length).toBe(1)
  await page.reload()
  await framme(page, 1)
  await expect(page.locator(overst)).toContainText('Parkallén 31A')
  const m = await minnet(page)
  expect([m.liked ?? [], m.saved ?? []]).toEqual([[], []])
})

test.describe('utan nät', () => {
  test.use({ natavbrott: true })
  test('svep utan uppkoppling skickas när den är tillbaka', async ({ page, context }, info) => {
    baraDator(info.project.name)
    await nyttRum(page)
    await context.setOffline(true)
    await gilla(page)
    await framme(page, 1)
    await expect(page.getByText('Svepen skickas när uppkopplingen är tillbaka')).toBeVisible()
    await context.setOffline(false)
    await expect(page.getByText('Svepen skickas när uppkopplingen är tillbaka')).toBeHidden()
    await page.reload()
    await framme(page, 1)
  })
})

test('när alla hem är svepta visas den gemensamma listan och en gemensam bokning', async ({ page, browser }, info) => {
  baraDator(info.project.name)
  const adress = await nyttRum(page)
  const du = await annanTelefon(browser, adress)
  await gaMed(du)
  const svepa = (p: Page, hem: string, d: 'y' | 'n') => p.request.post(`/api${adress}`, { data: { gor: 'svep', hem, d } })
  const [a, b, ...resten] = HEM.map((h) => h.slug)
  for (const p of [page, du]) {
    for (const h of [a!, b!]) expect((await svepa(p, h, 'y')).ok()).toBe(true)
    for (const h of resten) await svepa(p, h, 'n')
  }
  await page.reload()
  await expect(page.locator('h1')).toHaveText('Du har sett alla hem')
  await expect(traffar(page).locator('.mini')).toHaveCount(2)

  const epost = nyEpost()
  await page.getByRole('button', { name: 'Boka visning tillsammans' }).click()
  await expect(page.getByLabel('Meddelande')).toHaveValue(/Vi är två som har svept.*Boulevarden 21, fyran/s)
  await page.getByLabel('Namn').fill('Eva Test')
  await page.getByLabel('Mejl', { exact: true }).fill(epost)
  await page.getByLabel(/Mina uppgifter får sparas/).check()
  await page.getByRole('button', { name: 'Skicka till Markus' }).click()
  await expect(page.getByRole('heading', { name: 'Tack, Eva' })).toBeVisible()
  const [brev] = await mejlen(epost)
  expect(brev!.amne).toContain('Visningsförfrågan')
  await du.context().close()
})

test('den som lämnar rummet lämnar plats åt någon annan', async ({ page, browser }, info) => {
  baraDator(info.project.name)
  const adress = await nyttRum(page)
  const du = await annanTelefon(browser, adress)
  await gaMed(du)
  await du.getByRole('button', { name: 'Lämna rummet' }).click()
  await du.getByRole('button', { name: 'Tryck igen för att lämna' }).click()
  await expect(du).toHaveURL(/\/svep$/)
  await expect(page.getByText('Väntar på att någon ska gå med')).toBeVisible()
  await du.context().close()
})

test('ett rum som inte finns säger det och erbjuder ett nytt', async ({ page }) => {
  await ga(page, '/svep/abcdefghjkmn')
  await expect(page.locator('h1')).toHaveText('Rummet finns inte längre')
  await page.getByRole('button', { name: 'Skapa ett nytt rum' }).click()
  await expect(page.getByText('Väntar på att någon ska gå med')).toBeVisible()
})

test('rummet är tillgängligt, får plats på skärmen och syns inte i sökmotorer', async ({ page }) => {
  await nyttRum(page)
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/)
  await expect(page.getByLabel('Länk till rummet')).toHaveValue(page.url())
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes[0]!.target}`)).toEqual([])
})
