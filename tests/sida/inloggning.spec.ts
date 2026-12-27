import { type Browser } from '@playwright/test'
import { baraDator, expect, ga, inloggningsmejl, loggaIn, medMinne, minnet, nyAvsandare, nyEpost, synkat, test } from './stod.ts'

/** En helt egen webbläsare utan något gemensamt med de andra. */
const enhet = async (browser: Browser, sort: 'mobil' | 'dator') => {
  const c = await browser.newContext({
    baseURL: 'http://127.0.0.1:3100',
    extraHTTPHeaders: nyAvsandare(),
    ...(sort === 'mobil' ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } }),
  })
  return c.newPage()
}

test.beforeEach(({}, info) => baraDator(info.project.name))

test('ett hem som sparas i mobilen syns på datorn efter inloggning', async ({ browser }) => {
  const epost = nyEpost()
  const mobil = await enhet(browser, 'mobil')
  await ga(mobil, '/hem/stationsvagen-12')
  await mobil.getByRole('button', { name: 'Spara hemmet' }).click()
  await mobil.getByLabel('Anteckningar om').fill('Fråga om hissen')
  await loggaIn(mobil, epost)

  const dator = await enhet(browser, 'dator')
  await medMinne(dator, { saved: ['boulevarden-51'], notes: { 'stationsvagen-12': 'Nära tåget' } })
  await ga(dator, '/sparat')
  await expect(dator.locator('.sl')).toHaveCount(1)
  await dator.waitForTimeout(1000) // Inloggningstjänsten skickar högst ett mejl i sekunden till samma adress.
  await loggaIn(dator, epost, 2)
  await ga(dator, '/sparat')
  await expect(dator.locator('.sl h2')).toHaveText(['Boulevarden 51', 'Stationsvägen 12'])
  await expect(dator.locator('.sl textarea').nth(1)).toHaveValue('Fråga om hissen\n\nNära tåget')

  // Därefter följer ändringar med åt båda hållen.
  await dator.getByRole('button', { name: /Ta bort/ }).nth(1).click()
  await synkat(dator)
  await ga(mobil, '/sparat')
  await expect(mobil.locator('.sl h2')).toHaveText(['Boulevarden 51'])
})

test('länken i mejlet loggar in först när man trycker på knappen', async ({ page, request }) => {
  const epost = nyEpost()
  await medMinne(page, { saved: ['boulevarden-51'], prof: { name: 'Eva Test', feats: [] } })
  await ga(page, '/logga-in')
  await page.getByLabel('Mejladress').fill(epost)
  await page.getByRole('button', { name: 'Skicka inloggningsmejl' }).click()
  await expect(page.locator('h1')).toHaveText('Titta i din mejl')
  const { lank, amne, till } = await inloggningsmejl(epost)
  expect([amne, till]).toEqual(['Logga in på Markus Lindhés sida', epost])
  // Mejlprogram öppnar ofta länkar i förväg för att leta virus. Det får inte förbruka länken.
  for (let i = 0; i < 3; i++) expect((await request.get(lank)).status()).toBe(200)
  await ga(page, lank)
  // Den som har fått någon annans länk ska se vems konto det gäller innan något flyttas dit.
  await expect(page.getByRole('main')).toContainText(`logga in som ${epost}`)
  await page.getByRole('main').getByRole('button', { name: 'Logga in' }).click()
  await expect(page).toHaveURL('/konto')
  await expect(page.locator('h1')).toHaveText('Hej Eva')
  await expect(page.getByText(`Inloggad som ${epost}`)).toBeVisible()
  expect((await minnet(page)).saved).toEqual(['boulevarden-51'])

  await ga(page, '/logga-in')
  await expect(page.getByText(`Du är redan inloggad som ${epost}`)).toBeVisible()
  await page.context().clearCookies()
  await ga(page, lank)
  await page.getByRole('main').getByRole('button', { name: 'Logga in' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Länken har gått ut eller redan använts')
  await expect(page.getByRole('link', { name: 'Skicka ett nytt mejl' })).toBeVisible()
})

test('fel kod och fel adress ger besked om vad man kan göra', async ({ page }) => {
  await ga(page, '/logga-in')
  await page.getByLabel('Mejladress').fill('eva@test')
  await page.getByRole('button', { name: 'Skicka inloggningsmejl' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Mejladressen ser inte rätt ut')
  await expect(page.getByLabel('Mejladress')).toBeFocused()
  const epost = nyEpost()
  await page.getByLabel('Mejladress').fill(epost)
  await page.getByRole('button', { name: 'Skicka inloggningsmejl' }).click()
  const { kod } = await inloggningsmejl(epost)
  await page.getByLabel('Kod').fill(kod === '123456' ? '654321' : '123456')
  await page.getByRole('main').getByRole('button', { name: 'Logga in' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Koden stämmer inte eller har gått ut')
  await page.getByLabel('Kod').fill(`${kod.slice(0, 3)} ${kod.slice(3)}`)
  await page.getByRole('main').getByRole('button', { name: 'Logga in' }).click()
  await expect(page).toHaveURL('/konto')
})

test('utloggning tömmer webbläsaren, och inloggning hämtar tillbaka allt', async ({ page }) => {
  const epost = nyEpost()
  await medMinne(page, { saved: ['boulevarden-51'], liked: ['boulevarden-51'], nope: ['parkallen-13'], searches: [{ a: 'Täby Park' }] })
  await loggaIn(page, epost)
  await page.getByRole('button', { name: 'Logga ut' }).click()
  await expect(page.getByText('Du är inte inloggad.')).toBeVisible()
  expect((await minnet(page)).saved).toEqual([])
  expect((await page.context().cookies()).map((c) => c.name)).toEqual([])
  await page.waitForTimeout(1000)
  await loggaIn(page, epost, 2)
  expect(await minnet(page)).toMatchObject({ saved: ['boulevarden-51'], liked: ['boulevarden-51'], nope: ['parkallen-13'], searches: [{ a: 'Täby Park' }] })
})

test.describe('när nätet bryts', () => {
  test.use({ natavbrott: true })

  test('två flikar tappar inte varandras ändringar', async ({ page, context }) => {
    await loggaIn(page, nyEpost())
    await ga(page, '/hem/stationsvagen-12')
    const flik = await context.newPage()
    await ga(flik, '/hem/boulevarden-51')
    await synkat(flik)
    await context.setOffline(true)
    await page.getByRole('button', { name: 'Spara hemmet' }).click()
    await page.close()
    await flik.getByRole('button', { name: 'Spara hemmet' }).click()
    expect(await flik.evaluate(() => JSON.parse(localStorage.getItem('lindhe-konto')!).ko.length)).toBe(2)
    await context.setOffline(false)
    await synkat(flik)
    expect((await minnet(flik)).saved).toEqual(['boulevarden-51', 'stationsvagen-12'])
  })

  test('det man ändrar utan uppkoppling sparas när den kommer tillbaka', async ({ page, context }) => {
    await loggaIn(page, nyEpost())
    await ga(page, '/hem/stationsvagen-12')
    await context.setOffline(true)
    await page.getByRole('button', { name: 'Spara hemmet' }).click()
    await page.getByLabel('Anteckningar om').fill('Skrivet på tunnelbanan')
    await page.waitForTimeout(1200)
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('lindhe-konto')!).ko.length)).toBe(2)
    await context.setOffline(false)
    await synkat(page)
    await page.evaluate(() => localStorage.removeItem('lindhe-v1'))
    await ga(page, '/sparat')
    await expect(page.locator('.sl textarea')).toHaveValue('Skrivet på tunnelbanan')
  })
})

test('en inloggning som gått ut behåller ändringarna till nästa inloggning', async ({ page, context }) => {
  const epost = nyEpost()
  await medMinne(page, { saved: ['boulevarden-51'] })
  await loggaIn(page, epost)
  await context.clearCookies()
  await ga(page, '/hem/stationsvagen-12')
  await page.getByRole('button', { name: 'Spara hemmet' }).click()
  await ga(page, '/konto')
  await expect(page.getByText('Du har loggats ut.')).toBeVisible()
  await loggaIn(page, epost, 2)
  expect((await minnet(page)).saved).toEqual(['stationsvagen-12', 'boulevarden-51'])
})

test('nästa person som loggar in i samma webbläsare får inte den förras uppgifter', async ({ page, context }) => {
  await medMinne(page, { saved: ['boulevarden-51'], notes: { 'boulevarden-51': 'Evas hemlighet' } })
  await loggaIn(page, nyEpost())
  await context.clearCookies()
  await loggaIn(page, nyEpost())
  expect(await minnet(page)).toMatchObject({ saved: [], notes: {} })
})

test('den egna filen går att ladda ner', async ({ page }) => {
  const epost = nyEpost()
  await medMinne(page, { saved: ['boulevarden-51'], notes: { 'boulevarden-51': 'Fin utsikt' }, prof: { name: 'Eva Test', feats: ['Hiss'] } })
  await loggaIn(page, epost)
  const hamtning = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Ladda ner mina uppgifter' }).click()
  const fil = await hamtning
  expect(fil.suggestedFilename()).toBe('mina-uppgifter.json')
  const { default: fs } = await import('node:fs/promises')
  const u = JSON.parse(await fs.readFile(await fil.path(), 'utf8'))
  expect(u).toMatchObject({ mejl: epost, namn: 'Eva Test', sparadeHem: [{ hem: 'Boulevarden 51', anteckning: 'Fin utsikt' }] })
})

test('ett raderat konto försvinner överallt, även på den andra enheten', async ({ browser }) => {
  const epost = nyEpost()
  const [a, b] = [await enhet(browser, 'dator'), await enhet(browser, 'mobil')]
  await medMinne(a, { saved: ['boulevarden-51'], notes: { 'boulevarden-51': 'Bort med det' } })
  await loggaIn(a, epost)
  await a.waitForTimeout(1000)
  await loggaIn(b, epost, 2)
  await a.getByRole('button', { name: 'Radera kontot och allt sparat' }).click()
  await a.getByRole('button', { name: 'Tryck igen för att radera allt' }).click()
  await expect(a.getByText('Du är inte inloggad.')).toBeVisible()
  expect((await minnet(a)).saved).toEqual([])
  expect((await a.context().cookies()).length).toBe(0)
  await ga(b, '/sparat')
  await expect(b.getByText('Du har inte sparat något hem ännu.')).toBeVisible()
  expect((await minnet(b)).notes).toEqual({})
  await loggaIn(b, epost, 3)
  expect((await minnet(b)).saved).toEqual([])
})

test('servern svarar bara den som är inloggad, och bara sidans egna anrop', async ({ page, request }) => {
  const id = '00000000-0000-4000-8000-000000000000'
  expect((await request.post('/api/konto', { data: { id, andringar: [] } })).status()).toBe(401)
  expect((await request.get('/api/konto/uppgifter')).status()).toBe(401)
  expect((await request.post('/api/konto/radera', { data: {} })).status()).toBe(401)

  await loggaIn(page, nyEpost())
  const kakor = await page.context().cookies()
  const session = kakor.filter((c) => c.name.startsWith('sb-'))
  expect(session.length).toBeGreaterThan(0)
  expect(session.every((c) => c.httpOnly && c.sameSite === 'Lax')).toBe(true)
  const mitt = page.request
  expect((await mitt.post('/api/konto', { data: { id, andringar: [] } })).status()).toBe(409)
  const egen = kakor.find((c) => c.name === 'konto')!.value
  expect((await mitt.post('/api/konto', { data: { id: egen, andringar: [{ t: 'x' }] } })).status()).toBe(400)
  // Ett formulär på en annan webbplats kan bara skicka vanlig text, aldrig JSON.
  for (const adress of ['/api/konto', '/api/konto/radera', '/api/inloggning', '/api/anmalan']) {
    const svar = await mitt.post(adress, { headers: { 'content-type': 'text/plain' }, data: JSON.stringify({ id: egen, andringar: [] }) })
    expect(svar.status(), adress).toBe(415)
  }
  const ok = await mitt.post('/api/konto', { data: { id: egen, andringar: [] } })
  expect([ok.status(), ok.headers()['cache-control']]).toEqual([200, 'private, no-store'])
})

test('för många inloggningsmejl till samma adress stoppas', async ({ request }) => {
  const epost = nyEpost()
  const svar = []
  for (let i = 0; i < 6; i++) {
    // Olika avsändare, samma adress. Gränsen ska gälla den som får mejlen.
    svar.push((await request.post('/api/inloggning', { headers: nyAvsandare(), data: { epost } })))
    await new Promise((r) => setTimeout(r, 1050))
  }
  expect(svar.map((s) => s.status())).toEqual([200, 200, 200, 200, 200, 429])
  expect((await svar[5]!.json()).fel).toContain('Vänta en timme')
})

test('det går inte att gissa sig fram till koden', async ({ request }) => {
  const epost = nyEpost()
  await request.post('/api/inloggning', { data: { epost } })
  const { kod } = await inloggningsmejl(epost)
  for (let i = 0; i < 10; i++) {
    const svar = await request.post('/api/inloggning', { headers: nyAvsandare(), data: { epost, kod: String((Number(kod) + i + 1) % 1e6).padStart(6, '0') } })
    expect(svar.status()).toBe(400)
  }
  expect((await request.post('/api/inloggning', { headers: nyAvsandare(), data: { epost, kod } })).status()).toBe(429)
})

test('mejlet kan beställas på datorn och länken öppnas i mobilen', async ({ page, browser }) => {
  const epost = nyEpost()
  await ga(page, '/logga-in')
  await page.getByLabel('Mejladress').fill(epost)
  await page.getByRole('button', { name: 'Skicka inloggningsmejl' }).click()
  const mobil = await enhet(browser, 'mobil')
  await ga(mobil, (await inloggningsmejl(epost)).lank)
  await mobil.getByRole('main').getByRole('button', { name: 'Logga in' }).click()
  await expect(mobil.getByText(`Inloggad som ${epost}`)).toBeVisible()
})

test('en avklippt länk säger vad man kan göra', async ({ page }) => {
  await ga(page, '/logga-in/bekrafta?lank=x')
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Länken är inte hel')
  await expect(page.getByRole('main').getByRole('link', { name: 'Skicka ett nytt mejl' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('button', { name: 'Logga in' })).toBeHidden()
})

test('en länk går bara att använda för adressen den skickades till', async ({ request }) => {
  const epost = nyEpost()
  await request.post('/api/inloggning', { data: { epost } })
  const lank = new URL((await inloggningsmejl(epost)).lank, 'http://x').searchParams.get('lank')!
  expect((await request.post('/api/inloggning', { data: { lank } })).status()).toBe(400)
  const svar = await request.post('/api/inloggning', { data: { lank, epost: nyEpost() } })
  expect(svar.status()).toBe(400)
  expect((await svar.json()).fel).toContain('en annan mejladress')
  expect((await request.storageState()).cookies).toEqual([])
  expect((await request.get('/api/konto/uppgifter')).status()).toBe(401)
})

for (const las of [true, false]) {
  test(`ett sent svar i en annan flik fyller inte webbläsaren igen efter utloggning, ${las ? 'med' : 'utan'} stöd för lås`, async ({ page, context }) => {
    if (!las) await context.addInitScript(() => Object.defineProperty(navigator, 'locks', { value: undefined }))
    await medMinne(page, { saved: ['boulevarden-51'], notes: { 'boulevarden-51': 'Evas hemlighet' } })
    await loggaIn(page, nyEpost())
    const flik = await context.newPage()
    await ga(flik, '/hem/stationsvagen-12')
    await synkat(flik)
    let framme = () => {}
    const pavag = new Promise<void>((r) => (framme = r))
    await flik.route('/api/konto', async (r) => {
      const svar = await r.fetch()
      framme()
      await new Promise((klart) => setTimeout(klart, 1500))
      await r.fulfill({ response: svar })
    })
    await flik.getByRole('button', { name: 'Spara hemmet' }).click()
    await pavag
    await page.getByRole('button', { name: 'Logga ut' }).click()
    await expect(page.getByText('Du är inte inloggad.')).toBeVisible()
    await page.waitForTimeout(2000)
    expect(await minnet(page)).toMatchObject({ saved: [], notes: {} })
    expect(await page.evaluate(() => localStorage.getItem('lindhe-konto'))).toBeNull()
  })
}

test('ändringar som inte hann skickas väntar på sin ägare när någon annan loggar in', async ({ page, context }) => {
  const [eva, annan] = [nyEpost(), nyEpost()]
  await loggaIn(page, eva)
  await context.clearCookies()
  await ga(page, '/hem/stationsvagen-12')
  await page.getByRole('button', { name: 'Spara hemmet' }).click()
  await page.getByLabel('Anteckningar om').fill('Skrivet efter utloggningen')
  await ga(page, '/logga-in')
  await expect(page.getByRole('main')).toContainText(`logga in som ${eva}`)
  await loggaIn(page, annan)
  expect(await minnet(page)).toMatchObject({ saved: [], notes: {} })
  await page.getByRole('button', { name: 'Logga ut' }).click()
  await expect(page.getByText('Du är inte inloggad.')).toBeVisible()
  await loggaIn(page, eva, 2)
  expect(await minnet(page)).toMatchObject({ saved: ['stationsvagen-12'], notes: { 'stationsvagen-12': 'Skrivet efter utloggningen' } })
  expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual(['lindhe-konto', 'lindhe-v1'])
})

for (const knapp of ['Ladda ner mina uppgifter', 'Radera kontot och allt sparat']) {
  test(`har inloggningen gått ut säger ${knapp} att man ska logga in igen`, async ({ page, context }) => {
    await medMinne(page, { saved: ['boulevarden-51'] })
    await loggaIn(page, nyEpost())
    await context.clearCookies({ name: /^sb-/ })
    await page.getByRole('button', { name: knapp }).click()
    if (knapp.startsWith('Radera')) await page.getByRole('button', { name: 'Tryck igen för att radera allt' }).click()
    await expect(page.getByRole('status')).toContainText('Logga in igen')
    await expect(page.getByText('Du har loggats ut.', { exact: true })).toBeVisible()
    expect((await minnet(page)).saved).toEqual(['boulevarden-51'])
  })
}

test('pekar kakan på fel konto rättar sidan det själv', async ({ page, context }) => {
  const epost = nyEpost()
  await medMinne(page, { saved: ['boulevarden-51'] })
  await loggaIn(page, epost)
  await context.addCookies([{ name: 'konto', value: '00000000-0000-4000-8000-000000000000', url: 'http://127.0.0.1:3100' }])
  await ga(page, '/konto')
  await expect(page.getByText(`Inloggad som ${epost}`)).toBeVisible()
  expect((await minnet(page)).saved).toEqual(['boulevarden-51'])
})
