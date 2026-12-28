import { expect, ga, minnet, slat, test } from './stod.ts'

test('bilderna går att se i helskärm, bläddra med tangentbordet och stänga', async ({ page }) => {
  await ga(page, '/hem/boulevarden-21-fyra')
  const oppna = page.getByRole('button', { name: /bilder i helskärm/ })
  await oppna.click()
  const ruta = page.getByRole('dialog', { name: /Bilder på Boulevarden 21/ })
  await expect(ruta).toContainText('1 av')
  await expect(ruta.getByRole('button', { name: 'Föregående bild' })).toBeDisabled()
  await page.keyboard.press('ArrowRight')
  await expect(ruta).toContainText('2 av')
  // Planritningen är sista bilden.
  const antal = Number(/av (\d+)/.exec(slat(await ruta.locator('.raknare').textContent()))![1])
  for (let nr = 3; nr <= antal; nr++) {
    await page.keyboard.press('ArrowRight')
    await expect(ruta.locator('.raknare')).toHaveText(`${nr} av ${antal}`)
  }
  await expect(ruta.getByRole('button', { name: 'Nästa bild' })).toBeDisabled()
  await expect(ruta.locator('.bildtext')).toContainText('Planritning')
  await page.keyboard.press('Escape')
  await expect(ruta).toHaveCount(0)
  await expect(oppna).toBeFocused()
})

test('den som stänger helskärmen på en annan bild ser samma bild i bildspelet', async ({ page }) => {
  await ga(page, '/hem/boulevarden-21-fyra')
  await page.locator('.gs .ph').first().click()
  const ruta = page.getByRole('dialog')
  await ruta.getByRole('button', { name: 'Nästa bild' }).click()
  await expect(ruta.locator('.raknare')).toContainText('2 av')
  await ruta.getByRole('button', { name: 'Stäng' }).click()
  await expect(page.locator('.gal').getByRole('button', { name: 'Föregående bild' })).toBeEnabled()
})

test('planritningen går att förstora', async ({ page }) => {
  await ga(page, '/hem/stationsvagen-12')
  await page.getByRole('button', { name: 'Visa planritningen i helskärm' }).click()
  const plan = page.getByRole('dialog').getByRole('img', { name: /Planritning/ })
  await expect(plan).toBeVisible()
  // Ritningen får all höjd mellan raden överst och texten underst.
  const [bild, rad] = [await plan.boundingBox(), await page.locator('.hel-rad').boundingBox()]
  expect(Math.round(bild!.height)).toBe(Math.round(rad!.height))
})

test('på mobilen följer pris och bokning med tills rutan med samma sak syns', async ({ page, isMobile }) => {
  await ga(page, '/hem/stationsvagen-12')
  const rad = page.locator('.handling')
  if (!isMobile) return expect(rad).toBeHidden()
  await expect(rad).toBeVisible()
  expect(slat(await rad.textContent())).toContain('4 995 000 kr')
  await rad.getByRole('button').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.locator('.box').scrollIntoViewIfNeeded()
  await expect(rad).toBeHidden()
})

test('länken till hemmet går att kopiera', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }))
  await ga(page, '/hem/stationsvagen-12')
  await page.locator('.box').getByRole('button', { name: 'Dela hemmet' }).click()
  await expect(page.locator('.toast', { hasText: 'Länken är kopierad' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/hem\/stationsvagen-12$/)
})

test('kalkylen visar delarna och vad en högre ränta kostar', async ({ page }) => {
  await ga(page, '/hem/stationsvagen-12')
  const k = page.locator('.calc')
  for (const del of ['Ränta', 'Amortering', 'Avgift']) await expect(k.locator('.delar')).toContainText(del)
  await expect(k.locator('.hogre')).toContainText('5 % i ränta')
  const forut = await k.locator('.hogre b').textContent()
  await k.getByLabel(/^Ränta/).fill('4')
  await expect(k.locator('.hogre')).toContainText('6 % i ränta')
  await expect(k.locator('.hogre b')).not.toHaveText(forut!)
})

test('försäljningen går att räkna på, och inget är ifyllt i förväg', async ({ page }) => {
  await ga(page, '/salja')
  const k = page.locator('.saljkalkyl')
  await expect(k.locator('.res')).toContainText('Fyll i')
  for (const falt of await k.getByRole('textbox').all()) await expect(falt).toHaveValue('')
  await k.getByLabel(/Vad du tror/).fill('5000000')
  await k.getByLabel(/köpte för/).fill('3000000')
  await k.getByLabel(/Lån/).fill('2000000')
  expect(slat(await k.locator('.res').textContent())).toContain('2 560 000 kr')
  expect(slat(await k.textContent())).toContain('440 000 kr')
  await k.getByLabel(/Lån/).fill('6000000')
  expect(slat(await k.locator('.res').textContent())).toContain('saknas')
  await expect(k.getByRole('link', { name: 'Skatteverket' })).toHaveAttribute('href', /^https:\/\/www\.skatteverket\.se\//)
})

test('dygnet går att spela upp och pausa', async ({ page }) => {
  await ga(page, '/kvarteret')
  const tid = page.getByRole('slider', { name: 'Ljuset i kvarteret vid en annan tid' })
  const forut = await tid.inputValue()
  await page.getByRole('button', { name: 'Spela upp dygnet' }).click()
  await expect.poll(() => tid.inputValue()).not.toBe(forut)
  await page.getByRole('button', { name: 'Pausa' }).click()
  const paus = await tid.inputValue()
  await page.waitForTimeout(500)
  expect(await tid.inputValue()).toBe(paus)
})

test('banan runt korten fylls när man sveper', async ({ page }) => {
  await ga(page, '/svep')
  const fylld = () => page.locator('.lopp .fylld').getAttribute('stroke-dasharray')
  expect(await fylld()).toBe('0 100')
  await page.getByRole('button', { name: 'Gillar', exact: true }).click()
  await expect.poll(fylld).toBe(`${(100 / 19).toFixed(2)} 100`)
  expect((await minnet(page)).liked).toHaveLength(1)
})

test('kortets andra foto hämtas först när man pekar på kortet', async ({ page, isMobile }) => {
  test.skip(isMobile, 'gäller den som har mus')
  await ga(page, '/hem')
  const kort = page.locator('.card').first()
  await expect(kort.locator('.andra')).toHaveCount(0)
  await kort.hover()
  await expect(kort.locator('.andra')).toHaveCount(1)
})

test('startsidans text tonar bort när bilden öppnas, men inte för den som är på väg till knapparna', async ({ page, isMobile }) => {
  test.skip(isMobile, 'på mobilen ligger bilden still')
  await ga(page, '/')
  const text = page.locator('.hero-t')
  await page.mouse.wheel(0, 500)
  await expect.poll(() => text.evaluate((e) => Number(getComputedStyle(e).opacity))).toBeLessThan(0.1)
  await page.locator('.top a').last().focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Se alla hem', exact: true })).toBeFocused()
  await expect(text).toHaveCSS('opacity', '1')
})
