import { HEM, baraDator, expect, test } from './stod.ts'

test.beforeEach(({}, info) => baraDator(info.project.name))

test('gamla adresser med # leder till rätt hem', async ({ page }) => {
  for (const h of HEM) {
    await page.goto('about:blank')
    await page.goto(`/#hem-${h.slug}`)
    await expect(page).toHaveURL(`/hem/${h.slug}`)
    await expect(page.locator('h1')).toHaveText(h.titel)
  }
})

test('gamla adresser till vyerna fungerar', async ({ page }) => {
  for (const vy of ['svep', 'sparat', 'konto']) {
    await page.goto('about:blank')
    await page.goto(`/#${vy}`)
    await expect(page).toHaveURL(`/${vy}`)
  }
  await page.goto('about:blank')
  await page.goto('/#kvarteret')
  await expect(page.locator('#kvarteret')).toBeInViewport()
})

test('varje hem har egen beskrivning, delningsbild och strukturerad data', async ({ request }) => {
  const beskrivningar = new Set<string>()
  for (const h of HEM) {
    const html = await (await request.get(`/hem/${h.slug}`)).text()
    beskrivningar.add(html.match(/<meta name="description" content="([^"]+)"/)![1]!)
    expect(html).toMatch(new RegExp(`<link rel="canonical" href="https?://[^"/]+/hem/${h.slug}"`))
    expect(html, h.slug).toMatch(new RegExp(`property="og:image" content="[^"]*/hem/${h.slug}/opengraph-image`))
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)![1]!)
    expect(data['@type']).toBe('RealEstateListing')
    expect(data.offers?.price ?? null).toBe(h.pris)
  }
  expect(beskrivningar.size).toBe(19)
})

test('delningsbilden är en riktig bild i rätt storlek', async ({ request }) => {
  for (const adress of ['/hem/boulevarden-21-fyra', '/hem/vintergaloppsgatan-9', '/']) {
    const html = await (await request.get(adress)).text()
    const bild = new URL(html.match(/property="og:image" content="([^"]+)"/)![1]!.replaceAll('&amp;', '&'))
    const svar = await request.get(bild.pathname + bild.search)
    expect(svar.status()).toBe(200)
    expect(svar.headers()['content-type']).toBe('image/png')
    const png = await svar.body()
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
  }
})

test('sajtkartan har alla hem men inga privata sidor', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text()
  for (const h of HEM) expect(xml).toContain(`/hem/${h.slug}</loc>`)
  expect(xml).not.toMatch(/konto|sparat/)
})

test('sidan ber sökmotorer vänta tills lanseringen är godkänd', async ({ request }) => {
  for (const adress of ['/', '/hem', '/hem/boulevarden-51', '/kvarteret']) {
    expect(await (await request.get(adress)).text(), adress).toMatch(/<meta name="robots" content="noindex/)
  }
  expect(await (await request.get('/robots.txt')).text()).not.toContain('Sitemap')
})
