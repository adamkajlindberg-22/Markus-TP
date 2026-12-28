import { baraDator, expect, ga, medMinne, minnet, test } from './stod.ts'

test('integritetssidan säger vad som sparas, varför och hur länge, och är märkt som utkast', async ({ page }) => {
  await ga(page, '/')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Så hanteras dina uppgifter' }).click()
  await expect(page).toHaveURL('/integritet')
  await expect(page.getByRole('heading', { level: 1, name: 'Så hanteras dina uppgifter' })).toBeVisible()
  await expect(page.getByText('Det här är ett utkast')).toBeVisible()
  for (const [rubrik, tid] of [
    ['Meddelanden till Markus', '12 månader efter att Markus har markerat det som klart'],
    ['Konto och det du sparar', '24 månader efter att kontot senast användes'],
    ['Svep tillsammans', '30 dagar'],
    ['Skydd mot skräppost', 'Ett dygn'],
    ['Säkerhetskopior', '30 dagar'],
  ] as const) {
    await expect(page.getByRole('region', { name: rubrik, exact: true })).toContainText(tid)
  }
  await expect(page.getByRole('region', { name: 'Konto och det du sparar' })).toContainText('namn')
  await expect(page.getByRole('region', { name: 'Skydd mot skräppost' })).toContainText('mejladress')
  await expect(page.getByRole('region', { name: 'I din webbläsare' })).toContainText('Är du inloggad')
  await expect(page.getByRole('link', { name: 'Integritetsskyddsmyndigheten' })).toHaveAttribute('href', /^https:\/\/www\.imy\.se\//)
})

test('formuläret, kontot och inloggningen länkar till integritetssidan', async ({ page }) => {
  await ga(page, '/salja')
  await page.getByRole('button', { name: 'Berätta om ditt hem' }).click()
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Så hanteras dina uppgifter' })).toHaveAttribute('href', '/integritet')
  for (const adress of ['/konto', '/logga-in']) {
    await ga(page, adress)
    await expect(page.getByRole('main').getByRole('link', { name: 'Så hanteras dina uppgifter' })).toHaveAttribute('href', '/integritet')
  }
})

test('ett besök på ett hem räknas utan att något sparas i webbläsaren', async ({ page, context }) => {
  const anrop = page.waitForRequest('/api/besok')
  await ga(page, '/hem/boulevarden-27')
  const fraga = await anrop
  expect(fraga.postDataJSON()).toEqual({ hem: 'boulevarden-27' })
  expect((await fraga.response())!.status()).toBe(204)
  expect(await context.cookies()).toEqual([])
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
})

test('besöksräkningen tål skräp och stör aldrig sidan', async ({ context, request }, info) => {
  baraDator(info.project.name)
  const page = await context.newPage()
  for (const data of [{}, { hem: 7 }, { hem: 'x'.repeat(5000) }, { hem: "'; drop table listings" }]) {
    expect((await request.post('/api/besok', { data })).status()).toBe(204)
  }
  await page.route('/api/besok', (r) => r.abort())
  const fel: string[] = []
  page.on('pageerror', (e) => fel.push(e.message))
  await ga(page, '/hem/boulevarden-27')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(fel).toEqual([])
})

test('fel i sidans egna skript rapporteras, högst tre gånger och utan frågan i adressen', async ({ context }, info) => {
  baraDator(info.project.name)
  // En egen flik, eftersom den vanliga får testet att falla när något kastar ett fel.
  const page = await context.newPage()
  const rapporter: Record<string, string>[] = []
  await page.route('/api/fel', (r) => {
    rapporter.push(r.request().postDataJSON())
    return r.fulfill({ status: 204 })
  })
  await ga(page, '/hem?a=hemligt')
  const kasta = (text: string, skript: string) =>
    page.evaluate(([text, skript]) => {
      const fel = new Error(text)
      fel.stack = `Error: ${text}\n    at f (${skript}:1:2)`
      setTimeout(() => { throw fel })
    }, [text, skript] as const)
  await kasta('från ett tillägg', 'chrome-extension://abc/x.js')
  const eget = new URL('/_next/static/chunks/a.js', page.url()).href
  for (let i = 1; i <= 5; i++) await kasta(`trasigt ${i}`, eget)
  await expect.poll(() => rapporter.length).toBe(3)
  expect(rapporter[0]).toMatchObject({ namn: 'Error', text: 'trasigt 1', sida: '/hem' })
  expect(JSON.stringify(rapporter)).not.toContain('hemligt')
})

test('felrapporter från webbläsaren tas emot utan att svara med något', async ({ request }, info) => {
  baraDator(info.project.name)
  for (const data of [{}, { namn: 'TypeError', text: 'x is not a function', stack: 'TypeError: x\n at f (http://a.test/_next/a.js:1:2)', sida: '/hem' }, { text: 7 }]) {
    const svar = await request.post('/api/fel', { data })
    expect([svar.status(), await svar.text()]).toEqual([204, ''])
  }
})

test('den som bara har antecknat eller svept kan också radera det', async ({ page }) => {
  await medMinne(page, { notes: { 'boulevarden-27': 'Hög hyra' }, nope: ['boulevarden-46'] })
  await ga(page, '/konto')
  await page.getByRole('button', { name: 'Radera allt sparat' }).click()
  await page.getByRole('button', { name: 'Tryck igen för att radera allt' }).click()
  await expect(page.getByText('Allt i den här webbläsaren är raderat')).toBeVisible()
  expect(await minnet(page)).toMatchObject({ notes: {}, nope: [] })
})
