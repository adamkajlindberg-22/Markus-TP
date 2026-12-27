import { expect, ga, loggaInSomVanlig, test, direkt, telefonfoto } from './stod.ts'

const SIDOR = ['/admin', '/admin/anmalningar', '/admin/hem/ny', '/admin/ej-annonserade']

test('utloggade och vanliga användare får veta att sidan inte finns', async ({ v }) => {
  const { id, titel } = await v.nyttHem()
  const page = await v.besokare()
  const alla = [...SIDOR, `/admin/hem/${id}`, `/admin/hem/${id}/bilder`, `/admin/hem/${id}/visningar`, `/admin/hem/${id}/forhandsgranska`]
  const kontrollera = async () => {
    for (const adress of alla) {
      const svar = await ga(page, adress)
      expect([adress, svar!.status()]).toEqual([adress, 404])
      await expect(page.getByRole('heading', { name: 'Sidan finns inte' })).toBeVisible()
      expect(await svar!.text()).not.toContain(titel)
    }
  }
  await kontrollera()
  await loggaInSomVanlig(page)
  await expect(page.getByRole('link', { name: 'Till mäklarens vy' })).toHaveCount(0)
  await kontrollera()
})

test('en vanlig användare kan varken ändra hem, läsa anmälningar eller ladda upp bilder', async ({ v }) => {
  const { id } = await v.nyttHem()
  const page = await v.besokare()
  const forsok = async (vantat: number) => {
    for (const data of [{ gor: 'publicera', id, pa: true }, { gor: 'spara', id, falt: { pris: 1 } }, { gor: 'radera', id }, { gor: 'finnsinte', id }]) {
      expect((await page.request.post('/api/admin', { data })).status()).toBe(vantat)
    }
    const { buffer } = await telefonfoto('a.jpg', '#fff', 40, 30)
    expect((await page.request.post(`/api/admin/bild?hem=${id}`, { headers: { 'Content-Type': 'image/jpeg' }, data: buffer })).status()).toBe(vantat)
  }
  await forsok(401)
  await loggaInSomVanlig(page)
  await forsok(404)

  // Även den som går förbi sidan och pratar direkt med Supabase stoppas.
  const s = await direkt(page.context())
  const fil = `${id}/${crypto.randomUUID()}.webp`
  expect((await s.storage.from('hem').upload(fil, Buffer.from('x'), { contentType: 'image/webp' })).error).not.toBeNull()
  const { rows } = await v.db.query('select publicerad, pris from listings where id = $1', [id])
  expect(rows).toEqual([{ publicerad: null, pris: null }])
})

test('mäklaren hittar till vyn från sitt konto, och inloggningen förnyas av sig själv', async ({ page }) => {
  await ga(page, '/konto')
  await page.getByRole('link', { name: 'Till mäklarens vy' }).click()
  await expect(page.getByRole('heading', { name: 'Dina hem' })).toBeVisible()

  // Nyckeln görs för gammal, som efter en natt.
  const c = page.context()
  const delar = (await c.cookies()).filter((k) => /^sb-.*-auth-token(\.\d+)?$/.test(k.name)).sort((a, b) => a.name.localeCompare(b.name))
  const session = JSON.parse(Buffer.from(decodeURIComponent(delar.map((k) => k.value).join('')).replace(/^base64-/, ''), 'base64url').toString())
  const gammal = `base64-${Buffer.from(JSON.stringify({ ...session, expires_at: 1000 })).toString('base64url')}`
  expect(delar.length).toBeLessThan(3)
  const storlek = 3180
  await c.clearCookies({ name: /^sb-/ })
  const bitar = gammal.length > storlek ? gammal.match(new RegExp(`.{1,${storlek}}`, 'g'))! : [gammal]
  const namn = delar[0]!.name.replace(/\.\d+$/, '')
  await c.addCookies(bitar.map((value, i) => ({ ...delar[0]!, name: bitar.length > 1 ? `${namn}.${i}` : namn, value })))
  const svar = await ga(page, '/admin')
  expect(svar!.status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'Dina hem' })).toBeVisible()
  const efter = (await c.cookies()).filter((k) => k.name.startsWith(namn)).map((k) => k.value).join('')
  expect(efter).not.toBe(gammal)
  await ga(page, '/admin/anmalningar')
  await expect(page.getByRole('heading', { name: 'Anmälningar' })).toBeVisible()
})
