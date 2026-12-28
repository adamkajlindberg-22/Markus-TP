import { expect, test as bas, type Page } from '@playwright/test'

/** Samlar allt som går fel på sidan. Testet faller om något gör det. */
const test = bas.extend<{ fel: string[] }>({
  fel: [
    async ({ page }, use) => {
      const fel: string[] = []
      page.on('pageerror', (e) => fel.push(e.message))
      page.on('console', (m) => m.type() === 'error' && fel.push(m.text()))
      page.on('response', (s) => s.status() >= 400 && fel.push(`${s.status()} ${s.url()}`))
      page.on('request', (r) => !['GET', 'HEAD'].includes(r.method()) && fel.push(`${r.method()} ${r.url()}`))
      await use(fel)
      expect(fel).toEqual([])
    },
    { auto: true },
  ],
})

const oppna = async (page: Page, sida: string) => {
  await page.goto(sida, { waitUntil: 'networkidle' })
}

const SIDOR = ['', 'hem/', 'hem/stationsvagen-12/', 'hem/boulevarden-46/skriv-ut/', 'kvarteret/', 'svep/', 'sparat/', 'konto/', 'logga-in/', 'salja/', 'om/', 'integritet/']

for (const sida of SIDOR) {
  test(`/${sida} öppnas direkt, är märkt som testversion och syns inte i sökmotorer`, async ({ page }) => {
    await oppna(page, sida)
    await expect(page.getByText('Testversion.', { exact: false }).first()).toBeVisible()
    await expect(page.locator('h1')).toHaveCount(1)
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/)
    // Alla bilder som ska synas har laddats, och inget sticker ut åt sidan.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 500) {
        scrollTo(0, y)
        await new Promise((klart) => setTimeout(klart, 40))
      }
    })
    await page.waitForLoadState('networkidle')
    const trasiga = await page.evaluate(() => [...document.images].filter((b) => b.complete && !b.naturalWidth).map((b) => b.src))
    expect(trasiga).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
}

test('alla länkar på sidan leder till en sida som finns', async ({ page }) => {
  const sedda = new Set<string>()
  for (const sida of ['', 'hem/', 'kvarteret/', 'konto/']) {
    await oppna(page, sida)
    const har = await page.locator('a[href^="/"]').evaluateAll((a) => a.map((x) => (x as HTMLAnchorElement).href.split('#')[0]!))
    har.forEach((h) => sedda.add(h))
  }
  expect(sedda.size).toBeGreaterThan(20)
  for (const adress of sedda) expect((await page.request.get(adress)).status(), adress).toBe(200)
})

test('alla 19 hem finns, filtren fungerar och ligger kvar i adressen', async ({ page }) => {
  await oppna(page, 'hem/')
  await expect(page.locator('#hits')).toContainText('19 hem')
  await page.getByRole('combobox', { name: 'Rum' }).selectOption('2')
  const antal = await page.locator('#hits').textContent()
  await expect(page).toHaveURL(/\/Markus-TP\/hem\/\?.*rum=2/)
  await page.reload({ waitUntil: 'networkidle' })
  await expect(page.locator('#hits')).toHaveText(antal!)
  await expect(page.getByRole('combobox', { name: 'Rum' })).toHaveValue('2')
})

test('ett hem går att öppna, spara och hitta igen, och tillbakalänken minns filtret', async ({ page }) => {
  await oppna(page, 'hem/?sok=stationsv')
  await page.getByRole('main').getByRole('link', { name: /Stationsvägen 12/ }).first().click()
  await expect(page.locator('h1')).toContainText('Stationsvägen 12')
  await page.getByRole('main').getByRole('button', { name: /^Spara/ }).first().click()
  await page.getByRole('link', { name: 'Alla hem' }).click()
  await expect(page.getByLabel('Sök adress eller område')).toHaveValue('stationsv')
  await oppna(page, 'sparat/')
  await expect(page.getByRole('main').getByText('Stationsvägen 12').first()).toBeVisible()
})

test('kartan kan öppnas med ett visst hus valt', async ({ page }) => {
  await oppna(page, 'kvarteret/?hem=parkallen-31a')
  await expect(page.locator('.side')).toContainText('Parkallén 31A')
})

test('kartan går att se vid andra tider på dygnet', async ({ page }) => {
  await oppna(page, 'kvarteret/')
  const tid = page.getByRole('slider', { name: /annan tid/ })
  const ljus = page.locator('[data-skede]').first()
  await tid.fill('0')
  await expect(ljus).toHaveAttribute('data-skede', 'natt')
  await tid.fill('720')
  await expect(ljus).toHaveAttribute('data-skede', 'dag')
})

test('hemmet går att skriva ut, och det som kräver en server säger det', async ({ page }) => {
  await oppna(page, 'hem/boulevarden-46/')
  await page.getByRole('link', { name: 'Skriv ut inför visningen' }).click()
  await expect(page.locator('h1')).toHaveText('Boulevarden 46')
  await expect(page.getByRole('button', { name: 'Skriv ut' })).toBeVisible()
  await oppna(page, 'svep/')
  await expect(page.getByText('Svep tillsammans går inte att prova i testversionen')).toBeVisible()
  for (const adress of ['', 'salja/']) {
    await oppna(page, adress)
    await expect(page.getByRole('main')).not.toContainText('som inte annonseras')
  }
})

test('formuläret går att prova men skickar inget', async ({ page }) => {
  await oppna(page, 'hem/stationsvagen-12/')
  await page.getByRole('main').getByRole('button', { name: /visning|intress/i }).first().click()
  const ruta = page.getByRole('dialog')
  await expect(ruta).toContainText('Testversionen skickar inget')
  await ruta.getByLabel('Namn').fill('Eva Exempel')
  await ruta.getByLabel('Mejl').fill('eva@example.test')
  await ruta.getByLabel(/Mina uppgifter får sparas/).check()
  await ruta.locator('button.btn').click()
  await expect(ruta).toContainText('Tack, Eva')
  await expect(ruta).toContainText('Inget har skickats eller sparats')
})

test('inloggningen förklarar varför den inte går att prova', async ({ page }) => {
  await oppna(page, 'logga-in/')
  await expect(page.getByRole('main')).toContainText('Det går inte att logga in i testversionen')
})

test('gamla länkar leder rätt, och en okänd adress ger ett vänligt besked', async ({ page, fel }) => {
  await oppna(page, '#hem-boulevarden-51')
  await expect(page).toHaveURL(/\/Markus-TP\/hem\/boulevarden-51\/$/)
  await oppna(page, 'finns-inte')
  await expect(page.locator('h1')).toBeVisible()
  await expect(page.getByRole('main').getByRole('link').first()).toHaveAttribute('href', /^\/Markus-TP\//)
  expect(fel.splice(0).every((f) => f.includes('404'))).toBe(true)
})

test('en delad länk får rubrik och bild', async ({ page }) => {
  await oppna(page, 'hem/stationsvagen-12/')
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /Stationsvägen 12/)
  const bild = new URL((await page.locator('meta[property="og:image"]').getAttribute('content'))!)
  const svar = await page.request.get(bild.pathname)
  expect(svar.status()).toBe(200)
  expect(svar.headers()['content-type']).toBe('image/png')
})

test('fotona är skarpa på hemmets sida men små i listan', async ({ page }) => {
  const matt = (nummer: number) =>
    page.locator('main img').nth(nummer).evaluate(async (b: HTMLImageElement) => {
      b.scrollIntoView()
      await b.decode()
      const { width } = await createImageBitmap(await (await fetch(b.currentSrc)).blob())
      return { fil: width, visas: b.clientWidth }
    })
  await oppna(page, 'hem/stationsvagen-12/')
  const stor = await matt(0)
  expect(stor.fil).toBeGreaterThanOrEqual(stor.visas)
  // Prototypens bilder var 720 pixlar breda.
  if (stor.visas > 640) expect(stor.fil).toBeGreaterThan(1000)
  await oppna(page, 'hem/')
  // De två första korten är breda på dator, så det tredje mäts.
  const kort = await matt(2)
  expect(kort.fil).toBeGreaterThanOrEqual(kort.visas)
  expect(kort.fil).toBeLessThanOrEqual(640)
})
