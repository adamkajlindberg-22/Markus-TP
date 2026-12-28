import AxeBuilder from '@axe-core/playwright'
import { expect, synsForBesokaren, test } from './stod.ts'

test('Markus ser hur många besök varje hem har fått, men egna besök räknas inte', async ({ page, v }) => {
  const hem = await v.nyttHem()
  await v.api({ gor: 'publicera', id: hem.id, pa: true })
  await synsForBesokaren()
  const besokare = await v.besokare()
  for (let i = 0; i < 3; i++) {
    const raknat = besokare.waitForResponse('/api/besok')
    await besokare.goto(`/hem/${hem.slug}`)
    await raknat
  }
  const eget = page.waitForResponse('/api/besok')
  await page.goto(`/hem/${hem.slug}`)
  await eget

  await page.goto('/admin')
  await page.getByRole('link', { name: 'Se besöken' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Besök' })).toBeVisible()
  const rad = page.getByRole('row').filter({ hasText: hem.titel })
  await expect(rad.getByRole('cell')).toHaveText(['3', '3', '3'])

  const dag = page.getByRole('slider', { name: 'Dag' })
  await expect(dag).toHaveAttribute('aria-valuenow', '30')
  await dag.press('ArrowLeft')
  await expect(dag).toHaveAttribute('aria-valuenow', '29')
  await dag.press('Home')
  await expect(dag).toHaveAttribute('aria-valuenow', '1')

  await page.getByText('Visa dagarna i en tabell').click()
  await expect(page.getByRole('table', { name: 'Besök per dag' }).getByRole('row')).toHaveCount(31)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
  }
})

test('en vanlig besökare når inte besökssiffrorna', async ({ v }) => {
  const besokare = await v.besokare()
  expect((await besokare.goto('/admin/besok'))!.status()).toBe(404)
})
