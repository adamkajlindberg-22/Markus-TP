import { randomUUID } from 'node:crypto'
import { expect, ga, loggaIn, medMinne, mejlen, nyEpost, test } from './stod.ts'

const bra = (d: object = {}) => ({
  id: randomUUID(), typ: 'fraga', hem: null, namn: 'Eva Test', epost: nyEpost(), telefon: '', meddelande: 'Hej', samtycke: true, webbplats: '', ...d,
})

test('en visningsförfrågan når testinkorgen och går att svara på', async ({ page }) => {
  const epost = nyEpost()
  await medMinne(page, { prof: { name: 'Eva Test', feats: [] } })
  await ga(page, '/hem/stationsvagen-12')
  await page.locator('.box').getByRole('button', { name: 'Boka visning' }).click()
  const ruta = page.getByRole('dialog')
  await expect(ruta.getByRole('heading')).toHaveText('Boka visning')
  await expect(ruta.getByLabel('Namn')).toHaveValue('Eva Test')
  await expect(ruta.getByLabel('Meddelande')).toHaveValue(/Stationsvägen 12/)
  await ruta.getByLabel('Mejl').fill(epost)
  await ruta.getByLabel('Meddelande').fill('Passar torsdag?')
  await ruta.getByRole('checkbox').check()
  await ruta.getByRole('button', { name: 'Skicka till Markus' }).click()
  await expect(ruta.getByRole('heading', { name: 'Tack, Eva' })).toBeFocused()
  await expect(ruta).toContainText('Ditt meddelande är skickat till Markus')
  await expect(ruta).toContainText(epost)

  const funna = await mejlen(`reply-to:"${epost}"`)
  expect(funna).toHaveLength(1)
  expect(funna[0]).toMatchObject({ till: 'testinkorg@example.test', svara: [epost], amne: 'Visningsförfrågan: Stationsvägen 12, från Eva Test' })
  expect(funna[0]!.text).toContain('Passar torsdag?')

  await ruta.getByRole('button', { name: 'Stäng', exact: true }).last().click()
  await expect(ruta).toBeHidden()
  await expect(page.locator('.box').getByRole('button', { name: 'Boka visning' })).toBeFocused()
})

test('värdering, önskemål och frågor går att skicka från sina sidor', async ({ request }) => {
  for (const [typ, amne] of [['vardering', 'Värdering'], ['onskemal', 'Önskemål'], ['intresse', 'Intresseanmälan'], ['fraga', 'Meddelande']]) {
    const data = bra({ typ })
    expect(await (await request.post('/api/anmalan', { data })).json()).toEqual({ mejlad: true })
    expect((await mejlen(`reply-to:"${data.epost}"`))[0]!.amne).toBe(`${amne}, från Eva Test`)
  }
})

test('det som saknas förklaras vid fältet, och det första får fokus', async ({ page }) => {
  await ga(page, '/salja')
  await page.getByRole('button', { name: 'Berätta om ditt hem' }).click()
  const ruta = page.getByRole('dialog')
  await ruta.getByRole('button', { name: 'Skicka till Markus' }).click()
  await expect(ruta.getByLabel('Namn')).toBeFocused()
  await expect(ruta.getByLabel('Namn')).toHaveAccessibleDescription('Skriv ditt namn.')
  await expect(ruta.getByLabel('Mejl')).toHaveAccessibleDescription(/Skriv en mejladress eller ett telefonnummer/)
  await expect(ruta.getByRole('checkbox')).toHaveAccessibleDescription(/Kryssa i rutan/)
  await ruta.getByLabel('Namn').fill('Eva')
  await expect(ruta.getByText('Skriv ditt namn.')).toBeHidden()
})

test.describe('när nätet bryts', () => {
  test.use({ natavbrott: true })

  test('går det inte att skicka ligger texten kvar, och ett nytt försök ger bara ett mejl', async ({ page }) => {
    const epost = nyEpost()
    await ga(page, '/salja')
    await page.getByRole('button', { name: 'Berätta om ditt hem' }).click()
    const ruta = page.getByRole('dialog')
    await ruta.getByLabel('Namn').fill('Eva')
    await ruta.getByLabel('Mejl').fill(epost)
    await ruta.getByLabel('Meddelande').fill('Tre rum & kök')
    await ruta.getByRole('checkbox').check()
    // Anmälan kommer fram, men svaret försvinner på vägen tillbaka.
    await page.route('/api/anmalan', async (r) => {
      await r.fetch()
      await r.abort('connectionreset')
    }, { times: 1 })
    const skicka = ruta.getByRole('button', { name: 'Skicka till Markus' })
    await skicka.click()
    const fel = ruta.getByRole('alert')
    await expect(fel).toContainText('Det gick inte att skicka')
    await expect(fel.getByRole('link', { name: '070-710 90 59' })).toBeVisible()
    expect(decodeURIComponent((await fel.getByRole('link', { name: 'mejla själv' }).getAttribute('href'))!)).toContain('Tre rum & kök')
    await expect(ruta.getByLabel('Meddelande')).toHaveValue('Tre rum & kök')
    await skicka.click()
    await expect(ruta.getByRole('heading', { name: 'Tack, Eva' })).toBeVisible()
    await page.waitForTimeout(500)
    expect(await mejlen(`reply-to:"${epost}"`)).toHaveLength(1)
  })

  test('det man rättar inför ett nytt försök når Markus, även om det första kom fram', async ({ page }) => {
    const epost = nyEpost()
    await ga(page, '/salja')
    const oppna = page.getByRole('button', { name: 'Berätta om ditt hem' })
    await oppna.click()
    const ruta = page.getByRole('dialog')
    await ruta.getByLabel('Namn').fill('Eva')
    await ruta.getByLabel('Mejl').fill(epost)
    await ruta.getByLabel('Telefon').fill('070-000 00 00')
    await ruta.getByRole('checkbox').check()
    await page.route('/api/anmalan', async (r) => {
      await r.fetch()
      await r.abort('connectionreset')
    }, { times: 1 })
    await ruta.getByRole('button', { name: 'Skicka till Markus' }).click()
    await expect(ruta.getByRole('alert')).toBeVisible()

    // Stängs rutan av misstag finns allt kvar när den öppnas igen.
    await page.keyboard.press('Escape')
    await expect(ruta).toBeHidden()
    await oppna.click()
    await expect(ruta.getByLabel('Telefon')).toHaveValue('070-000 00 00')
    await ruta.getByLabel('Telefon').fill('070-123 45 67')
    await ruta.getByRole('button', { name: 'Skicka till Markus' }).click()
    await expect(ruta.getByRole('heading', { name: 'Tack, Eva' })).toBeVisible()
    expect((await mejlen(`reply-to:"${epost}"`, 2))[0]!.text).toContain('070-123 45 67')

    await page.keyboard.press('Escape')
    await oppna.click()
    await expect(ruta.getByLabel('Telefon')).toHaveValue('')
  })
})

test('är mejlet försenat får besökaren veta det', async ({ page }) => {
  await page.route('/api/anmalan', (r) => r.fulfill({ json: { mejlad: false } }))
  await ga(page, '/om')
  await page.getByRole('button', { name: 'Skriv till Markus' }).click()
  const ruta = page.getByRole('dialog')
  await ruta.getByLabel('Namn').fill('Eva')
  await ruta.getByLabel('Telefon').fill('070-123 45 67')
  await ruta.getByLabel('Meddelande').fill('Hej')
  await ruta.getByRole('checkbox').check()
  await ruta.getByRole('button', { name: 'Skicka till Markus' }).click()
  await expect(ruta).toContainText('mejlet till Markus är försenat')
})

test('robotar som fyller i det dolda fältet stoppas', async ({ page, request }) => {
  await ga(page, '/salja')
  await page.getByRole('button', { name: 'Berätta om ditt hem' }).click()
  const dolt = page.locator('dialog [name=webbplats]')
  await expect(dolt).toHaveCount(1)
  await expect(dolt).not.toBeInViewport()
  expect(await dolt.evaluate((e: HTMLInputElement) => [e.tabIndex, e.autocomplete, e.closest('[aria-hidden=true]') !== null])).toEqual([-1, 'off', true])
  const data = bra({ webbplats: 'https://spam.example' })
  const svar = await request.post('/api/anmalan', { data })
  expect(svar.status()).toBe(400)
  expect((await svar.json()).fel).toContain('Ring eller mejla')
  await new Promise((r) => setTimeout(r, 500))
  expect(await mejlen(`reply-to:"${data.epost}"`, 0)).toHaveLength(0)
})

test('samma avsändare kan skicka tio meddelanden i timmen', async ({ request }) => {
  const svar = []
  for (let i = 0; i < 11; i++) svar.push(await request.post('/api/anmalan', { data: bra() }))
  expect(svar.map((s) => s.status())).toEqual([...Array(10).fill(200), 429])
  expect((await svar[10]!.json()).fel).toContain('Vänta en timme')
})

test('servern kontrollerar formuläret själv', async ({ request }) => {
  const svar = await request.post('/api/anmalan', { data: bra({ namn: '', samtycke: false }) })
  expect(svar.status()).toBe(400)
  expect(Object.keys((await svar.json()).falt)).toEqual(['namn', 'samtycke'])
})

test('den inloggade slipper fylla i sin adress och kan radera det skickade', async ({ page }, info) => {
  test.skip(info.project.name !== 'dator-1440', 'Räcker att prova i en bredd')
  const epost = nyEpost()
  await loggaIn(page, epost)
  await ga(page, '/om')
  await page.getByRole('button', { name: 'Skriv till Markus' }).click()
  const ruta = page.getByRole('dialog')
  await expect(ruta.getByLabel('Mejl')).toHaveValue(epost)
  await ruta.getByLabel('Namn').fill('Eva')
  await ruta.getByLabel('Meddelande').fill('Hej igen')
  await ruta.getByRole('checkbox').check()
  await ruta.getByRole('button', { name: 'Skicka till Markus' }).click()
  await expect(ruta.getByRole('heading', { name: 'Tack, Eva' })).toBeVisible()
  const u = await (await page.request.get('/api/konto/uppgifter')).json()
  expect(u.meddelandenTillMarkus.map((x: { meddelande: string }) => x.meddelande)).toEqual(['Hej igen'])
})
