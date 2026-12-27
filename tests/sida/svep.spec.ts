import { baraDator, expect, ga, medMinne, minnet, test, HEM } from './stod.ts'

const overst = '.sw:not([aria-hidden])'

test('knapparna gillar, avvisar och ångrar', async ({ page }) => {
  await ga(page, '/svep')
  await expect(page.locator(overst)).toContainText('Boulevarden 21')
  await expect(page.getByRole('button', { name: 'Ångra senaste svepet' })).toBeDisabled()
  await page.getByRole('button', { name: 'Gillar', exact: true }).click()
  await expect(page.locator(overst)).toContainText('Parkallén 31A')
  await page.getByRole('button', { name: 'Inte för mig' }).click()
  await expect(page.locator(overst)).toContainText('Stationsvägen 12')
  await expect(page.getByText('2 av 19 hem')).toBeVisible()
  let m = await minnet(page)
  expect([m.liked, m.nope, m.saved]).toEqual([['boulevarden-21-fyra'], ['parkallen-31a'], ['boulevarden-21-fyra']])
  await page.getByRole('button', { name: 'Ångra senaste svepet' }).click()
  await page.getByRole('button', { name: 'Ångra senaste svepet' }).click()
  await expect(page.locator(overst)).toContainText('Boulevarden 21')
  m = await minnet(page)
  expect([m.liked, m.nope, m.saved]).toEqual([[], [], []])
})

test('fyra gillade med piltangenterna visar smaken', async ({ page }, info) => {
  baraDator(info.project.name)
  await ga(page, '/svep')
  for (let i = 1; i <= 4; i++) {
    await page.keyboard.press('ArrowRight')
    await expect(page.getByText(`${i} av 19 hem`)).toBeVisible()
  }
  const smak = page.locator('.taste').first()
  await expect(smak).toContainText('Det här återkommer')
  for (const drag of ['3 rum', 'Täby Park', 'Balkong', 'Runt 85 m²']) await expect(smak).toContainText(drag)
  await page.keyboard.press('Backspace')
  await expect(page.getByText('3 av 19 hem')).toBeVisible()
})

test('kortet går att dra åt höger, och ett kort drag ångrar sig', async ({ page }) => {
  await ga(page, '/svep')
  const kort = await page.locator(overst).boundingBox()
  const x = kort!.x + kort!.width / 2
  const y = kort!.y + kort!.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 60, y, { steps: 4 })
  await page.mouse.up()
  await expect(page.getByText('0 av 19 hem')).toBeVisible()
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 140, y, { steps: 6 })
  await page.mouse.up()
  await expect(page.getByText('1 av 19 hem')).toBeVisible()
  expect((await minnet(page)).liked).toEqual(['boulevarden-21-fyra'])
})

test('när alla hem är svepta visas favoriterna och en väg till Markus', async ({ page }) => {
  const [a, b, c, ...resten] = HEM.map((h) => h.slug)
  await medMinne(page, { liked: [a, b, c], nope: resten, saved: [a, b, c] })
  await ga(page, '/svep')
  await expect(page.locator('h1')).toHaveText('Du har sett alla hem')
  await expect(page.locator('.done .mini')).toHaveCount(3)
  await expect(page.getByRole('button', { name: 'Skicka din smak till Markus' })).toBeVisible()
  await page.getByRole('button', { name: 'Svep om från början' }).click()
  await expect(page.getByText('0 av 19 hem')).toBeVisible()
})

test('Läs mer öppnar hemmets sida', async ({ page }) => {
  await ga(page, '/svep')
  await page.getByRole('link', { name: 'Läs mer om Boulevarden 21, fyran' }).click()
  await expect(page).toHaveURL('/hem/boulevarden-21-fyra')
})
