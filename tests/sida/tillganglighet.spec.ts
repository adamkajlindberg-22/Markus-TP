import AxeBuilder from '@axe-core/playwright'
import { baraDator, expect, ga, medMinne, test } from './stod.ts'

const SIDOR = ['/', '/hem', '/hem/stationsvagen-12', '/kvarteret', '/svep', '/salja', '/om', '/sparat', '/konto', '/hem/finns-inte']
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

test('mejlrutan klarar WCAG 2.2 AA', async ({ page }) => {
  await ga(page, '/salja')
  await page.getByRole('button', { name: 'Berätta om ditt hem' }).click()
  const { violations } = await new AxeBuilder({ page }).include('dialog').analyze()
  expect(violations.map((v) => v.id)).toEqual([])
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
