import AxeBuilder from '@axe-core/playwright'
import { expect, ga, laddaUpp, omDagar, redo, synsForBesokaren, telefonfoto, test, type Testhem } from './stod.ts'
import type { Page } from '@playwright/test'

async function medBilder(page: Page, h: Testhem) {
  await ga(page, `/admin/hem/${h.id}/bilder`)
  await laddaUpp(page, [await telefonfoto('1.jpg', '#bfd4e6', 900, 600), await telefonfoto('2.jpg', '#5b1a2e', 900, 600), await telefonfoto('3.jpg', '#ffffff', 800, 800)])
  await page.getByLabel('Rum på bild 1').selectOption('Kök')
  await page.getByLabel('Rum på bild 2').selectOption('Sovrum')
  await page.getByLabel('Rum på bild 3').selectOption('Planritning')
  await expect(page.getByRole('heading', { name: 'Planritning', exact: true })).toBeVisible()
}

test('Markus pekar ut fotona på planritningen, och besökaren ser var i hemmet man är', async ({ page, v }) => {
  test.slow()
  const h = await v.nyttHem()
  await medBilder(page, h)

  // Med fingret på ritningen.
  await page.getByText('Var är bild 1 tagen?').click()
  const ritning = page.getByRole('group', { name: 'Bild 1 på planritningen' })
  const ruta = (await ritning.locator('.punktyta').boundingBox())!
  await ritning.locator('.punktyta').click({ position: { x: ruta.width * 0.25, y: ruta.height * 0.5 } })
  await expect(page.locator('.toast')).toHaveText('Bild 1 är utmärkt på planritningen')
  // Med tangentbordet.
  await page.getByText('Var är bild 2 tagen?').click()
  const andra = page.getByRole('group', { name: 'Bild 2 på planritningen' })
  await andra.getByRole('slider', { name: 'Från vänster' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.toast')).toHaveText('Bild 2 är utmärkt på planritningen')
  const { rows } = await v.db.query("select plan_x::float8 as x, plan_y::float8 as y from listing_images where listing_id = $1 and typ = 'foto' order by ordning", [h.id])
  expect(Math.abs(rows[0].x - 25)).toBeLessThan(1.5)
  expect(Math.abs(rows[0].y - 50)).toBeLessThan(1.5)
  expect(rows[1].x).toBe(51)
  await page.reload()
  await redo(page)

  await v.api({ gor: 'publicera', id: h.id, pa: true })
  const eva = await v.besokare()
  await ga(eva, `/hem/${h.slug}`)
  const plan = eva.getByRole('navigation', { name: 'Fotona på planritningen' })
  await expect(plan.getByRole('button')).toHaveCount(2)
  await expect(plan.getByRole('button', { name: /Kök/ })).toHaveAttribute('aria-current', 'true')
  await expect(eva.locator('.gal .var')).toContainText('1 av 2: Kök')
  await plan.getByRole('button', { name: /Sovrum/ }).click()
  await expect(eva.locator('.gal .var')).toContainText('2 av 2: Sovrum')
  await expect(plan.getByRole('button', { name: /Sovrum/ })).toHaveAttribute('aria-current', 'true')
  expect(await eva.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  const { violations } = await new AxeBuilder({ page: eva }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  expect(violations.map((x) => `${x.id}: ${x.nodes[0]!.target}`)).toEqual([])

  // Tas en punkt bort finns fotot kvar, men utan plats på ritningen.
  await page.getByText('Bild 1 är utmärkt på planritningen. Ändra').click()
  await page.getByRole('group', { name: 'Bild 1 på planritningen' }).getByRole('button', { name: 'Ta bort punkten' }).click()
  await expect(page.getByText('Punkten är borttagen')).toBeVisible()
  await synsForBesokaren()
  await ga(eva, `/hem/${h.slug}`)
  await expect(plan.getByRole('button')).toHaveCount(1)
  await expect(eva.locator('.gal .gs img')).toHaveCount(2)
})

test('en visning går att lägga i kalendern, men inte en som är fullbokad', async ({ v }) => {
  const h = await v.nyttHem()
  await v.api({ gor: 'visning', id: h.id, dag: omDagar(5), fran: '17:00', till: '17:30', platser: '' })
  await v.api({ gor: 'publicera', id: h.id, pa: true })
  const eva = await v.besokare()
  await ga(eva, `/hem/${h.slug}`)
  const lank = eva.locator('.tider').getByRole('link', { name: /Lägg i kalendern/ })
  const svar = await eva.request.get((await lank.getAttribute('href'))!)
  expect(svar.status()).toBe(200)
  expect(svar.headers()['content-type']).toContain('text/calendar')
  const fil = await svar.text()
  expect(fil).toContain(`SUMMARY:Visning: ${h.titel}`)
  expect(fil).toMatch(/DTSTART:\d{8}T1[56]0000Z/)
  expect((await eva.request.get(`/hem/${h.slug}/kalender?visning=99999999-0000-4000-8000-000000000000`)).status()).toBe(404)
  await v.db.query('update viewings set platser = 1 where listing_id = $1', [h.id])
  await v.db.query(
    `insert into leads (id, typ, listing_id, viewing_id, namn, telefon, meddelande, samtycke) select gen_random_uuid(), 'visning', $1, id, 'Bo', '070-000 00 00', 'Hej', now() from viewings where listing_id = $1`,
    [h.id],
  )
  await v.api({ gor: 'uppdatera', id: h.id })
  await synsForBesokaren()
  await ga(eva, `/hem/${h.slug}`)
  await expect(eva.locator('.tider')).toContainText('Fullbokad')
  await expect(lank).toHaveCount(0)
})
