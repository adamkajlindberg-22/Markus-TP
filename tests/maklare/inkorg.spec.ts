import { randomUUID } from 'node:crypto'
import { expect, ga, test } from './stod.ts'

test('en anmälan går från Ny till Kontaktad och Klar, och kan raderas', async ({ page, v }) => {
  const h = await v.nyttHem()
  const namn = `Test ${randomUUID().slice(0, 8)}`
  await v.db.query(
    `insert into leads (id, typ, listing_id, namn, epost, meddelande, samtycke, status) values (gen_random_uuid(), 'fraga', $1, $2, 'x@example.test', 'Hej! Finns <b>hiss</b>?', now(), 'ny')`,
    [h.id, namn],
  )
  await ga(page, '/admin/anmalningar')
  const anmalan = page.getByRole('article').filter({ hasText: namn })
  await expect(anmalan.getByText('Hej! Finns <b>hiss</b>?')).toBeVisible()
  await expect(anmalan.getByRole('link', { name: /^Ring/ })).toHaveCount(0)
  const status = async () => (await v.db.query('select status from leads where namn = $1', [namn])).rows[0]?.status
  for (const [text, varde] of [['Kontaktad', 'kontaktad'], ['Klar', 'klar'], ['Ny', 'ny']] as const) {
    await anmalan.getByRole('button', { name: text, exact: true }).click()
    await expect(anmalan).toHaveCount(0)
    await page.getByRole('group', { name: 'Status', exact: true }).getByRole('button', { name: new RegExp(`^${text} \\(`) }).click()
    await expect(anmalan).toBeVisible()
    expect(await status()).toBe(varde)
  }
  await anmalan.getByRole('button', { name: /^Radera/ }).click()
  expect(await status()).toBe('ny')
  await anmalan.getByRole('button', { name: /^Tryck igen/ }).click()
  await expect(anmalan).toHaveCount(0)
  expect(await status()).toBeUndefined()
})
