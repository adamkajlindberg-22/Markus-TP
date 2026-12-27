import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { loggaIn, synkat } from '../sida/stod.ts'
import { expect, ga, mejlen, nyEpost, test, type Testhem, type Verktyg } from './stod.ts'

const skickaUt = () => promisify(execFile)(process.execPath, ['--conditions=react-server', 'scripts/skicka-bevakningar.ts'])
const kvartSedan = (v: Verktyg, h: Testhem) => v.db.query("update listings set publicerad = now() - interval '16 minutes' where id = $1", [h.id])
const nyaHemsmejl = async (epost: string) => (await mejlen(`to:"${epost}"`)).filter((m) => m.amne.startsWith('Nytt hem'))

test('ett nytt hem ger exakt ett mejl till rätt person, och ett klick stänger av', async ({ v }) => {
  test.slow()
  const [h, annat] = [await v.nyttHem({ pris: '4 250 000', rum: '3', boarea: '71' }), await v.nyttHem()]
  const [eva, bo] = [await v.besokare(), await v.besokare()]
  const [evas, bos] = [nyEpost(), nyEpost()]
  // Eva bevakar just det här hemmets gata, Bo har samma sökning men har inte slagit på mejl.
  for (const [page, epost] of [[eva, evas], [bo, bos]] as const) {
    await loggaIn(page, epost)
    await page.request.post('/api/konto', { data: { id: (await page.context().cookies()).find((k) => k.name === 'konto')!.value, andringar: [{ t: 'sokning', filter: { q: h.titel }, pa: true }] } })
    await page.reload()
  }
  await eva.getByRole('region', { name: 'Mejl om nya hem' }).getByRole('checkbox', { name: new RegExp(h.titel) }).click()
  await expect(eva.getByText('Du får mejl när ett nytt hem passar')).toBeVisible()
  await synkat(eva)
  await v.db.query("update saved_searches set bevakad_fran = now() - interval '1 hour' where bevakning and filter->>'q' = $1", [h.titel])

  await v.api({ gor: 'publicera', id: h.id, pa: true })
  await skickaUt()
  expect(await nyaHemsmejl(evas)).toHaveLength(0)
  await kvartSedan(v, h)
  await Promise.all([skickaUt(), skickaUt()])
  await skickaUt()
  const brev = await nyaHemsmejl(evas)
  expect(brev).toHaveLength(1)
  expect(brev[0]!.amne).toBe(`Nytt hem som passar dig: ${h.titel}`)
  expect(brev[0]!.text).toContain('Stämmer med din sökning')
  expect(await nyaHemsmejl(bos)).toHaveLength(0)

  const lank = new URL(/https?:\S+\/avregistrera\?n=[0-9a-f-]+/.exec(brev[0]!.text)![0])
  // Den som öppnar länken behöver inte vara inloggad.
  const telefon = await v.besokare()
  await ga(telefon, lank.pathname + lank.search)
  await expect(telefon.locator('h1')).toHaveText('Du får inga fler mejl om nya hem')
  // I den webbläsare där Eva är inloggad visar Mitt konto rätt direkt, även om servern är långsam.
  await eva.route('**/api/avregistrera?*', async (r) => {
    await new Promise((klart) => setTimeout(klart, 500))
    await r.continue()
  })
  await v.db.query("update saved_searches set bevakning = true, bevakad_fran = now() where filter->>'q' = $1 and user_id = (select id from auth.users where email = $2)", [h.titel, evas])
  await ga(eva, lank.pathname + lank.search)
  await expect(eva.locator('h1')).toHaveText('Du får inga fler mejl om nya hem')
  await synkat(eva)
  await eva.getByRole('main').getByRole('link', { name: 'Mitt konto' }).click()
  await expect(eva.getByRole('checkbox', { name: new RegExp(h.titel) })).not.toBeChecked()
  await eva.reload()
  await expect(eva.getByRole('checkbox', { name: new RegExp(h.titel) })).not.toBeChecked()

  await v.db.query('update listings set titel = titel || $2 where id = $1', [annat.id, ` ${h.titel}`])
  await v.api({ gor: 'publicera', id: annat.id, pa: true })
  await kvartSedan(v, annat)
  await skickaUt()
  expect(await nyaHemsmejl(evas)).toHaveLength(1)
})

test('mejlprogrammets egen avregistrering fungerar med ett anrop', async ({ v }) => {
  const page = await v.besokare()
  const epost = nyEpost()
  await loggaIn(page, epost)
  await page.getByRole('checkbox', { name: /Hem som liknar dem jag har gillat/ }).click()
  await expect(page.getByText('Du får mejl när ett nytt hem passar')).toBeVisible()
  const { rows } = await v.db.query('select p.avregistrering as n from profiles p join auth.users u on u.id = p.id where u.email = $1', [epost])
  const svar = await (await v.besokare()).request.post(`/api/avregistrera?n=${rows[0].n}`, { form: { 'List-Unsubscribe': 'One-Click' }, maxRedirects: 0 })
  expect(svar.status()).toBe(200)
  await page.reload()
  await expect(page.getByRole('checkbox', { name: /Hem som liknar dem jag har gillat/ })).not.toBeChecked()
})
