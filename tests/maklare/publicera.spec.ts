import { randomUUID } from 'node:crypto'
import { slat } from '../sida/stod.ts'
import { expect, ga, laddaUpp, omDagar, redo, synsForBesokaren, telefonfoto, test } from './stod.ts'

test('mäklaren lägger till ett hem med bilder och visning, publicerar det och får en anmälan', async ({ page, v }) => {
  test.slow()
  const titel = `Testgatan ${randomUUID().slice(0, 8)}`
  await ga(page, '/admin')
  await page.getByRole('link', { name: 'Lägg till ett hem' }).click()
  await page.getByLabel('Adress eller namn').fill(titel)
  await page.getByLabel('Område').fill('Täby Park')
  await page.getByRole('button', { name: 'Lägg till hemmet' }).click()
  await expect(page.getByText('Välj boendeform.')).toBeVisible()
  await expect(page.getByLabel('Boendeform')).toBeFocused()
  await page.getByLabel('Boendeform').selectOption('Bostadsrätt')
  await page.getByRole('button', { name: 'Lägg till hemmet' }).click()
  await expect(page).toHaveURL(/\/admin\/hem\/[0-9a-f-]{36}$/)
  const id = page.url().split('/').pop()!
  v.stada(id)
  await expect(page.getByRole('heading', { level: 1, name: titel })).toBeVisible()
  await expect(page.getByText('Utkast, syns inte på sidan')).toBeVisible()
  await expect(page.getByText('Hemmet har inga bilder än.')).toBeVisible()

  await page.getByLabel('Status').selectOption('Till salu')
  await page.getByLabel('Rum', { exact: true }).fill('3')
  await page.getByLabel('Boarea, m²').fill('71,5')
  await page.getByLabel('Pris, kr').fill('4 250 000')
  await page.getByLabel('Rubrik').fill('Trea med balkong mot parken')
  await page.getByLabel('Beskrivning').fill('Första stycket.\n\nAndra stycket.')
  await page.getByLabel('Balkong', { exact: true }).check()
  await page.getByRole('button', { name: 'Spara ändringarna' }).click()
  await expect(page.getByText('Allt är sparat')).toBeVisible()

  await page.getByRole('link', { name: 'Bilder', exact: true }).click()
  await expect(page.locator('input[type=file]')).toBeAttached()
  await redo(page)
  await laddaUpp(page, [await telefonfoto('ett.jpg', '#bfd4e6'), await telefonfoto('tva.jpg', '#5b1a2e')])
  await expect(page.getByText('2 bilder visas inte')).toBeVisible()
  await page.getByLabel('Rum på bild 1').selectOption('Kök')
  await expect(page.getByText('1 bild visas inte')).toBeVisible()
  await page.getByLabel('Rum på bild 2').selectOption('Balkong')
  await expect(page.getByText('Visas inte på sidan än')).toHaveCount(0)

  await page.getByRole('link', { name: 'Visningar', exact: true }).click()
  await expect(page).toHaveURL(/visningar$/)
  await expect(page.getByRole('heading', { name: 'Lägg till en visning' })).toBeVisible()
  await page.getByLabel('Dag').fill(omDagar(6))
  await page.getByLabel('Börjar').fill('17:00')
  await expect(page.getByLabel('Slutar')).toHaveValue('17:30')
  await page.getByLabel('Antal platser').fill('1')
  await page.getByRole('button', { name: 'Lägg till visningen' }).click()
  await expect(page.locator('.vlista b')).toHaveText(/kl\. 17\.00 till 17\.30/)
  await expect(page.getByText('Bokade platser: 0 av 1')).toBeVisible()

  // Inget syns för besökaren förrän hemmet är publicerat.
  const { rows } = await v.db.query('select slug from listings where id = $1', [id])
  const adress = `/hem/${rows[0].slug}`
  const eva = await v.besokare()
  expect((await ga(eva, adress))!.status()).toBe(404)

  await page.getByRole('link', { name: 'Förhandsgranska' }).click()
  await expect(page.getByText('Så här ser besökaren hemmet.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: titel })).toBeVisible()
  await expect(page.locator('.gal img')).toHaveCount(2)
  await page.getByRole('link', { name: 'Tillbaka till ändringarna' }).click()
  await page.getByRole('button', { name: 'Publicera hemmet' }).click()
  await expect(page.getByText('Syns på sidan').first()).toBeVisible()
  await synsForBesokaren()

  expect((await ga(eva, adress))!.status()).toBe(200)
  await expect(eva.getByRole('heading', { level: 1, name: titel })).toBeVisible()
  expect(slat(await eva.locator('.box').textContent())).toContain('4 250 000 kr')
  await expect(eva.getByText('Andra stycket.')).toBeVisible()
  await expect(eva.getByRole('img', { name: `Kök, ${titel}` })).toBeVisible()
  await expect(eva.locator('.tider')).toContainText('kl. 17.00 till 17.30')
  const bild = await eva.request.get((await eva.locator('.gal img').first().getAttribute('src'))!)
  expect(bild.status()).toBe(200)

  await eva.locator('.box').getByRole('button', { name: 'Boka visning' }).click()
  const ruta = eva.getByRole('dialog')
  await expect(ruta.getByRole('combobox')).toContainText('kl. 17.00 till 17.30')
  await ruta.getByLabel('Namn').fill('Eva Test')
  await ruta.getByLabel('Telefon').fill('070-000 00 00')
  await ruta.getByLabel('Mejl').fill('eva@example.test')
  await ruta.getByRole('checkbox').check()
  await ruta.getByRole('button', { name: 'Skicka till Markus' }).click()
  await expect(ruta.getByText(/Du har valt visningen .* kl\. 17\.00 till 17\.30/)).toBeVisible()

  // Platsen är tagen, och nästa besökare ser det.
  await synsForBesokaren()
  const bo = await v.besokare()
  await ga(bo, adress)
  await expect(bo.locator('.tider')).toContainText('Fullbokad')

  await ga(page, '/admin/anmalningar')
  const anmalan = page.getByRole('article').filter({ has: page.getByRole('link', { name: titel }) })
  await expect(anmalan.getByRole('heading', { name: 'Eva Test' })).toBeVisible()
  await expect(anmalan.getByText(/Vald visning: .* 17\.00/)).toBeVisible()
  await expect(anmalan.getByRole('link', { name: 'Ring 070-000 00 00' })).toHaveAttribute('href', 'tel:0700000000')
  await expect(anmalan.getByRole('link', { name: 'Mejla Eva' })).toHaveAttribute('href', /^mailto:eva@example\.test\?/)
})

test('två besökare om sista platsen: den som kommer sist får veta det och kan välja en annan tid', async ({ v }) => {
  const h = await v.nyttHem()
  for (const [fran, till] of [['17:00', '17:30'], ['18:00', '18:30']]) {
    expect((await v.api({ gor: 'visning', id: h.id, dag: omDagar(5), fran, till, platser: fran === '17:00' ? '1' : '' })).status).toBe(200)
  }
  await v.api({ gor: 'publicera', id: h.id, pa: true })
  const oppna = async (namn: string) => {
    const page = await v.besokare()
    await ga(page, `/hem/${h.slug}`)
    await page.locator('.box').getByRole('button', { name: 'Boka visning' }).click()
    const ruta = page.getByRole('dialog')
    await ruta.getByLabel('Namn').fill(namn)
    await ruta.getByLabel('Mejl').fill(`${namn.toLowerCase()}@example.test`)
    await ruta.getByRole('checkbox').check()
    return ruta
  }
  const [eva, bo] = [await oppna('Eva'), await oppna('Bo')]
  await eva.getByRole('button', { name: 'Skicka till Markus' }).click()
  await expect(eva.getByRole('heading', { name: 'Tack, Eva' })).toBeVisible()
  await bo.getByRole('button', { name: 'Skicka till Markus' }).click()
  await expect(bo.getByText('Den visningen är fullbokad. Välj en annan tid.')).toBeVisible()
  await expect(bo.getByRole('combobox')).toBeFocused()
  await bo.getByRole('combobox').selectOption({ index: 2 })
  await bo.getByRole('button', { name: 'Skicka till Markus' }).click()
  await expect(bo.getByRole('heading', { name: 'Tack, Bo' })).toBeVisible()
  await expect(bo.getByText(/Du har valt visningen .* kl\. 18\.00/)).toBeVisible()
  const { rows } = await v.db.query('select namn, viewing_id is not null as vald from leads where listing_id = $1 order by namn', [h.id])
  expect(rows).toEqual([{ namn: 'Bo', vald: true }, { namn: 'Eva', vald: true }])
})

test('ett sålt hem lämnar listorna men sidan finns kvar, och ett dolt hem försvinner direkt', async ({ page, v }) => {
  const h = await v.nyttHem({ pris: '3 100 000', boarea: '60', rubrik: 'Tvåa i Täby Park' })
  await v.api({ gor: 'publicera', id: h.id, pa: true })
  const besokare = await v.besokare()
  await ga(besokare, `/hem?q=${encodeURIComponent(h.titel)}`)
  await expect(besokare.getByRole('main').getByRole('link', { name: h.titel })).toBeVisible()

  await ga(page, `/admin/hem/${h.id}`)
  await page.getByLabel('Status').selectOption('Såld')
  await page.getByRole('button', { name: 'Spara ändringarna' }).click()
  await expect(page.getByText('Allt är sparat')).toBeVisible()
  await synsForBesokaren()
  await ga(besokare, '/hem')
  await expect(besokare.getByRole('main').getByRole('link', { name: h.titel })).toHaveCount(0)
  expect((await ga(besokare, `/hem/${h.slug}`))!.status()).toBe(200)
  const ruta = besokare.locator('.box')
  await expect(ruta).toContainText('Såld')
  await expect(ruta).not.toContainText('3 100 000')
  await expect(ruta.getByRole('button', { name: 'Boka visning' })).toHaveCount(0)
  await expect(ruta.getByRole('button', { name: 'Beskriv vad du söker' })).toBeVisible()
  expect(await (await besokare.request.get('/sitemap.xml')).text()).not.toContain(h.slug)

  await page.getByRole('button', { name: 'Dölj hemmet' }).click()
  await expect(page.getByText('Utkast, syns inte på sidan')).toBeVisible()
  await synsForBesokaren()
  expect((await ga(besokare, `/hem/${h.slug}`))!.status()).toBe(404)
})

test('ett publicerat eller dolt hem blir rätt för besökaren även när annat ändras samtidigt', async ({ page, v }) => {
  const h = await v.nyttHem()
  let klar = false
  const besokare = Promise.all(
    ['/hem', `/hem/${h.slug}`].map(async (adress) => {
      while (!klar) await page.request.get(adress)
    }),
  )
  // En läsning som började före ändringen får inte lägga tillbaka det gamla när den är klar.
  for (const [i, pa] of [true, false, true, false].entries()) {
    const annat = v.api({ gor: 'uppdatera', id: h.id })
    await new Promise((klart) => setTimeout(klart, 3 + i * 2))
    await Promise.all([annat, page.request.post('/api/admin', { data: { gor: 'publicera', id: h.id, pa } })])
    await expect.poll(async () => (await page.request.get(`/hem/${h.slug}`)).status(), { timeout: 4000 }).toBe(pa ? 200 : 404)
  }
  klar = true
  await besokare
})
