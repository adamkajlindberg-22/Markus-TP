import { expect, ga, mejlen, test } from './stod.ts'

// Panelen visar den senaste hämtningen, så testet körs bara i en bredd åt gången.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'maklare-360', 'Räcker att prova i en bredd'))

test('mäklaren hämtar hem och ser hur det gick, även när det går fel', async ({ page, v }) => {
  test.slow()
  await v.db.query('truncate hamtningar')
  // Själva hämtningen provas i databastesterna. Här ska ingen riktig sida anropas.
  await page.route('/api/admin', (r) => (r.request().postDataJSON().gor === 'hamta' ? r.fulfill({ json: {} }) : r.continue()))
  await ga(page, '/admin')
  const panel = page.getByRole('region', { name: 'Hämtning från Mäklarringen' })
  await expect(panel).toContainText('Hemmen har inte hämtats från Mäklarringen än.')
  const knapp = panel.getByRole('button', { name: 'Hämta nu' })
  await knapp.click()
  await expect(panel).toContainText('Hämtar hemmen från Mäklarringen.')
  await expect(knapp).toHaveAttribute('aria-disabled', 'true')

  const { rows } = await v.db.query('insert into hamtningar default values returning id')
  await page.waitForTimeout(2500)
  await expect(panel).toContainText('Hämtar hemmen från Mäklarringen.')
  await v.db.query('update hamtningar set slut = now(), nya = 2, andrade = 1 where id = $1', [rows[0].id])
  await expect(panel).toContainText('2 nya hem ligger bland utkasten och 1 hem uppdaterades.')
  await expect(knapp).not.toHaveAttribute('aria-disabled')

  await v.db.query("insert into hamtningar (slut, fel) values (now(), 'Sidan visade inga hem.')")
  await ga(page, '/admin')
  await expect(panel).toContainText('Hemmen gick inte att hämta från Mäklarringen')
  await expect(panel).toContainText('Sidan visade inga hem. Inget på sidan har ändrats. Uppgifterna från')

  await v.db.query("insert into hamtningar (start) values (now() + interval '1 second')")
  await v.db.query("update hamtningar set start = now() - interval '1 hour' where slut is null")
  await ga(page, '/admin')
  await expect(panel).toContainText('Hämtningen avbröts.')
  await v.db.query('truncate hamtningar')
})

test('varningsmejlet säger vad som hände och att inget har ändrats', async () => {
  const { mejlaHamtfel } = await import('../../lib/post.ts')
  Object.assign(process.env, { MEJL_SERVER: 'smtp://127.0.0.1:54325', MEJL_FRAN: 'Sidan <sidan@example.test>', ANMALAN_TILL: 'testinkorg@example.test' })
  const fel = `Prov ${Date.now()}`
  await mejlaHamtfel(fel)
  const [m] = await mejlen(`"${fel}"`)
  expect(m!.amne).toBe('Hemmen gick inte att hämta från Mäklarringen')
  expect(m!.text).toContain('Inget på din sida har ändrats.')
  expect(m!.text).toContain('Försök igen med knappen Hämta nu.')
})
