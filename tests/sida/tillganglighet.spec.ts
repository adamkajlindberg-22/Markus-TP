import AxeBuilder from '@axe-core/playwright'
import { baraDator, expect, ga, loggaIn, medMinne, nyEpost, test } from './stod.ts'

const SIDOR = ['/', '/hem', '/hem/stationsvagen-12', '/kvarteret', '/svep', '/svep/finnsinterum', '/salja', '/om', '/integritet', '/sparat', '/konto', '/logga-in', '/logga-in/bekrafta?lank=x#eva@example.test', '/hem/finns-inte']
const MINNE = {
  saved: ['stationsvagen-12', 'boulevarden-51'],
  cmp: ['stationsvagen-12', 'boulevarden-51'],
  liked: ['boulevarden-21-fyra', 'parkallen-31a', 'stationsvagen-12'],
  prof: { name: 'Eva', rmin: '2', feats: ['Balkong'] },
  searches: [{ a: 'Täby Park' }],
}

for (const lage of ['light', 'dark'] as const) {
  for (const adress of SIDOR) {
    test(`${adress} klarar WCAG 2.2 AA i ${lage === 'light' ? 'ljust' : 'mörkt'} läge`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: lage, reducedMotion: 'reduce' })
      await medMinne(page, MINNE)
      await ga(page, adress)
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
        .analyze()
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
    })
  }
}

test('formuläret klarar WCAG 2.2 AA, även med fel och efter att det skickats', async ({ page }) => {
  const kontrollera = async () => {
    const { violations } = await new AxeBuilder({ page }).include('dialog').analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
  }
  await page.route('/api/anmalan', (r) => r.fulfill({ json: { mejlad: true } }))
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await ga(page, '/salja')
    await page.getByRole('button', { name: 'Berätta om ditt hem' }).click()
    const ruta = page.getByRole('dialog')
    await kontrollera()
    await ruta.getByRole('button', { name: 'Skicka till Markus' }).click()
    await expect(ruta.getByText('Skriv ditt namn.')).toBeVisible()
    await kontrollera()
    await ruta.getByLabel('Namn').fill('Eva')
    await ruta.getByLabel('Mejl').fill('eva@example.test')
    await ruta.getByRole('checkbox').check()
    await ruta.getByRole('button', { name: 'Skicka till Markus' }).click()
    await expect(ruta.getByRole('heading', { name: 'Tack, Eva' })).toBeVisible()
    await kontrollera()
  }
})

test('den inloggades konto och kodsteget klarar WCAG 2.2 AA', async ({ page }, info) => {
  baraDator(info.project.name)
  const kontrollera = async () => {
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
  }
  const epost = nyEpost()
  await loggaIn(page, epost)
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await kontrollera()
  }
  await page.getByRole('button', { name: 'Logga ut' }).click()
  await expect(page.getByText('Du är inte inloggad.')).toBeVisible()
  await ga(page, '/logga-in')
  await page.getByLabel('Mejladress').fill(epost)
  await page.getByRole('button', { name: 'Skicka inloggningsmejl' }).click()
  await page.getByLabel('Kod').fill('000000')
  await page.getByRole('main').getByRole('button', { name: 'Logga in' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible()
  await kontrollera()
})

test('första tabbstoppet är en synlig genväg till innehållet', async ({ page }, info) => {
  baraDator(info.project.name)
  await ga(page, '/')
  await page.keyboard.press('Tab')
  const genvag = page.getByRole('link', { name: 'Hoppa till innehållet' })
  await expect(genvag).toBeFocused()
  expect((await genvag.boundingBox())!.height).toBeGreaterThan(20)
})

test('minskad rörelse stänger av animationerna', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await ga(page, '/')
  expect(await page.locator('.oval i').first().evaluate((e) => getComputedStyle(e).animationName)).toBe('none')
})
