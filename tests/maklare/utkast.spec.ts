import { gorTillAgent } from '../../lib/agent-sql.ts'
import { loggaIn } from '../sida/stod.ts'
import { expect, ga, laddaUpp, nyEpost, omDagar, synsForBesokaren, telefonfoto, test } from './stod.ts'

const SPARA = { name: 'Spara ändringarna' }

test('det man skriver medan något sparas finns kvar', async ({ page, v }) => {
  const h = await v.nyttHem()
  await ga(page, `/admin/hem/${h.id}`)
  await page.getByLabel('Rubrik').fill('Ny rubrik')
  await page.route('/api/admin', async (r) => {
    await new Promise((klart) => setTimeout(klart, 1500))
    await r.continue()
  })
  await page.getByRole('button', SPARA).click()
  await expect(page.getByRole('button', { name: 'Sparar' })).toBeVisible()
  await page.getByLabel('Beskrivning').fill('Skrivet under tiden')
  await expect(page.getByRole('button', SPARA)).toBeVisible()
  await expect(page.getByText('1 ändring är inte sparad')).toBeVisible()
  await expect(page.getByLabel('Rubrik')).toHaveValue('Ny rubrik')
  await expect(page.getByLabel('Beskrivning')).toHaveValue('Skrivet under tiden')
  await page.getByRole('button', SPARA).click()
  await expect(page.getByText('Allt är sparat')).toBeVisible()
  const { rows } = await v.db.query('select rubrik, beskrivning from listings where id = $1', [h.id])
  expect(rows).toEqual([{ rubrik: 'Ny rubrik', beskrivning: ['Skrivet under tiden'] }])
})

test('har ett fält ändrats på en annan enhet får mäklaren se båda och välja', async ({ page, v }) => {
  const h = await v.nyttHem({ rubrik: 'Först' })
  await ga(page, `/admin/hem/${h.id}`)
  await page.getByLabel('Rubrik').fill('Från telefonen')
  const dator = await v.annanEnhet()
  await ga(dator, `/admin/hem/${h.id}`)
  await dator.getByLabel('Rubrik').fill('Från datorn')
  await dator.getByRole('button', SPARA).click()
  await expect(dator.getByText('Allt är sparat')).toBeVisible()

  // Telefonen har inte laddat om, så den får veta det först när den sparar.
  const rubrik = async () => (await v.db.query('select rubrik from listings where id = $1', [h.id])).rows[0].rubrik
  await page.getByRole('button', SPARA).click()
  await expect(page.getByText('Sparat efter att du började skriva: ”Från datorn”')).toBeVisible()
  expect(await rubrik()).toBe('Från datorn')
  await ga(page, `/admin/hem/${h.id}`)
  await expect(page.getByLabel('Rubrik')).toHaveValue('Från telefonen')
  await expect(page.getByText('Sparat efter att du började skriva: ”Från datorn”')).toBeVisible()
  await page.getByRole('button', { name: 'Visa fältet' }).click()
  await expect(page.getByLabel('Rubrik')).toBeFocused()
  // Varken sparraden eller sidhuvudet får ligga över fältet.
  const synligt = () =>
    page.getByLabel('Rubrik').evaluate((e) => {
      const { left, top, bottom } = e.getBoundingClientRect()
      return [top + 4, bottom - 4].every((y) => document.elementFromPoint(left + 20, y) === e)
    })
  await expect.poll(synligt).toBe(true)

  await page.getByRole('button', { name: /^Använd det sparade/ }).click()
  await expect(page.getByLabel('Rubrik')).toHaveValue('Från datorn')
  await expect(page.getByText('Allt är sparat')).toBeVisible()

  await dator.getByLabel('Rubrik').fill('Datorn igen')
  await dator.getByRole('button', SPARA).click()
  await expect(dator.getByText('Allt är sparat')).toBeVisible()
  await page.getByLabel('Rubrik').fill('Telefonen vinner')
  await page.getByRole('button', SPARA).click()
  await expect(page.getByText('Sparat efter att du började skriva: ”Datorn igen”')).toBeVisible()
  await page.getByRole('button', SPARA).click()
  await expect(page.getByText('Allt är sparat')).toBeVisible()
  expect(await rubrik()).toBe('Telefonen vinner')
})

test('en gammal sida på telefonen raderar inte rum och beskrivning från datorn', async ({ page, v }) => {
  const h = await v.nyttHem()
  await ga(page, `/admin/hem/${h.id}/bilder`)
  await laddaUpp(page, [await telefonfoto('1.jpg', '#bfd4e6', 600, 400), await telefonfoto('2.jpg', '#5b1a2e', 600, 400)])
  const dator = await v.annanEnhet()
  await ga(dator, `/admin/hem/${h.id}/bilder`)
  await dator.getByLabel('Rum på bild 1').selectOption('Kök')
  await expect(dator.getByText('Visas inte på sidan än')).toHaveCount(1)
  await dator.getByLabel('Egen beskrivning av bild 1').fill('Kök med köksö')
  await dator.getByLabel('Egen beskrivning av bild 1').blur()
  const nu = async () => (await v.db.query('select rum, alt_text as alt from listing_images where listing_id = $1 order by ordning', [h.id])).rows[0]
  await expect.poll(nu).toEqual({ rum: 'Kök', alt: 'Kök med köksö' })

  await page.getByLabel('Rum på bild 1').selectOption('Matplats')
  await expect.poll(nu).toEqual({ rum: 'Matplats', alt: 'Kök med köksö' })
  await expect(page.getByLabel('Egen beskrivning av bild 1')).toHaveValue('Kök med köksö')
  await page.getByLabel('Egen beskrivning av bild 1').focus()
  await page.getByLabel('Egen beskrivning av bild 1').blur()
  await page.getByLabel('Rum på bild 2').selectOption('Hall')
  await expect(page.getByText('Visas inte på sidan än')).toHaveCount(0)
  expect(await nu()).toEqual({ rum: 'Matplats', alt: 'Kök med köksö' })
})

test('halvskrivna nya hem, visningar och bildtexter finns kvar när sidan laddas om', async ({ page, v }) => {
  const h = await v.nyttHem()
  await ga(page, '/admin/hem/ny')
  await page.getByLabel('Adress eller namn').fill('Halvgatan 1')
  await page.getByLabel('Boendeform').selectOption('Villa')
  await ga(page, '/admin/hem/ny')
  await expect(page.getByLabel('Adress eller namn')).toHaveValue('Halvgatan 1')
  await expect(page.getByLabel('Boendeform')).toHaveValue('Villa')
  await page.getByRole('button', { name: 'Börja om' }).click()
  await expect(page.getByLabel('Adress eller namn')).toHaveValue('')
  await ga(page, '/admin/hem/ny')
  await expect(page.getByLabel('Adress eller namn')).toHaveValue('')

  await ga(page, `/admin/hem/${h.id}/visningar`)
  await page.getByLabel('Dag').fill(omDagar(3))
  await page.getByLabel('Börjar').fill('15:00')
  await ga(page, `/admin/hem/${h.id}/visningar`)
  await expect(page.getByLabel('Dag')).toHaveValue(omDagar(3))
  await expect(page.getByLabel('Slutar')).toHaveValue('15:30')
  await page.getByRole('button', { name: 'Lägg till visningen' }).click()
  await expect(page.locator('.vlista b')).toHaveText(/kl\. 15\.00 till 15\.30/)
  await expect(page.getByLabel('Dag')).toHaveValue('')

  await ga(page, `/admin/hem/${h.id}/bilder`)
  await laddaUpp(page, [await telefonfoto('1.jpg', '#bfd4e6', 600, 400)])
  await page.getByLabel('Egen beskrivning av bild 1').fill('Utsikt mot')
  await ga(page, `/admin/hem/${h.id}/bilder`)
  await expect(page.getByLabel('Egen beskrivning av bild 1')).toHaveValue('Utsikt mot')
  await page.getByRole('button', { name: 'Spara beskrivningen' }).click()
  await expect(page.getByText('Visas inte på sidan än')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Spara beskrivningen' })).toHaveCount(0)
  expect((await v.db.query('select alt_text from listing_images where listing_id = $1', [h.id])).rows[0].alt_text).toBe('Utsikt mot')
})

test('har inloggningen gått ut finns texten kvar när mäklaren har loggat in igen', async ({ v }) => {
  const h = await v.nyttHem()
  const page = await v.besokare()
  const epost = nyEpost()
  await loggaIn(page, epost)
  expect(await gorTillAgent(v.db, epost)).toBe(true)
  await ga(page, `/admin/hem/${h.id}/visningar`)
  await page.getByLabel('Dag').fill(omDagar(3))
  await page.getByLabel('Börjar').fill('15:00')
  await page.context().clearCookies()
  await page.getByRole('button', { name: 'Lägg till visningen' }).click()
  await expect(page.getByText('Du har loggats ut. Det du har skrivit finns kvar.')).toBeVisible()
  await loggaIn(page, epost, 2)
  await ga(page, `/admin/hem/${h.id}/visningar`)
  await expect(page.getByLabel('Börjar')).toHaveValue('15:00')
})

test('en bokad visning som försvinner hos Mäklarringen syns bara för mäklaren och går att visa igen', async ({ page, v }) => {
  const h = await v.nyttHem()
  const { id } = await v.api({ gor: 'visning', id: h.id, dag: omDagar(4), fran: '12:00', till: '12:30', platser: '2' })
  await v.api({ gor: 'publicera', id: h.id, pa: true })
  await v.db.query(
    `insert into leads (id, typ, listing_id, viewing_id, namn, epost, meddelande, samtycke) values (gen_random_uuid(), 'visning', $1, $2, 'Eva', 'eva@example.test', 'Hej', now())`,
    [h.id, id],
  )
  await v.db.query('update viewings set dold = now() where id = $1', [id])
  await ga(page, '/admin')
  await expect(page.getByRole('link', { name: h.titel })).toContainText('1 bokad visning är borttagen hos Mäklarringen')
  await ga(page, `/admin/hem/${h.id}/visningar`)
  await expect(page.locator('.vlista')).toContainText('finns inte längre hos Mäklarringen och syns inte på sidan. 1 har anmält sig')
  await page.getByRole('button', { name: /^Visa på sidan igen/ }).click()
  await expect(page.getByText('Bokade platser: 1 av 2')).toBeVisible()
  await synsForBesokaren()
  const besokare = await v.besokare()
  await ga(besokare, `/hem/${h.slug}`)
  await expect(besokare.locator('.tider')).toContainText('kl. 12.00 till 12.30')
})

test.describe('när svaret till besökaren försvinner', () => {
  test.use({ natavbrott: true })
  test('den som redan har bokat den sista platsen kan rätta sin anmälan', async ({ v }) => {
    const h = await v.nyttHem()
    await v.api({ gor: 'visning', id: h.id, dag: omDagar(5), fran: '17:00', till: '17:30', platser: '1' })
    await v.api({ gor: 'publicera', id: h.id, pa: true })
    const eva = await v.besokare()
    await ga(eva, `/hem/${h.slug}`)
    await eva.locator('.box').getByRole('button', { name: 'Boka visning' }).click()
    const ruta = eva.getByRole('dialog')
    await ruta.getByLabel('Namn').fill('Eva')
    await ruta.getByLabel('Mejl').fill('eva@example.test')
    await ruta.getByRole('checkbox').check()
    await eva.route('/api/anmalan', async (r) => {
      await r.fetch()
      await r.abort('connectionreset')
    }, { times: 1 })
    await ruta.getByRole('button', { name: 'Skicka till Markus' }).click()
    await expect(ruta.getByRole('alert')).toContainText('Det gick inte att skicka')
    await ruta.getByLabel('Mejl').fill('eva.ny@example.test')
    await ruta.getByRole('button', { name: 'Skicka till Markus' }).click()
    await expect(ruta.getByRole('heading', { name: 'Tack, Eva' })).toBeVisible()
  })
})
