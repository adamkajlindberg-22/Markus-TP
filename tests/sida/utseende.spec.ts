import { HEM } from '../stod/hem.ts'
import { expect, ga, test } from './stod.ts'

test('korten fyller hela bredden på mobilen och sista raden på datorn', async ({ page, isMobile }) => {
  await ga(page, '/hem')
  const [rutnat, kort] = await page.evaluate(() => {
    const matt = (e: Element) => {
      const { left, right, top } = e.getBoundingClientRect()
      return { left, right, top }
    }
    return [matt(document.querySelector('.grid')!), [...document.querySelectorAll('.card')].map(matt)] as const
  })
  if (isMobile) for (const k of kort) expect(k.right - k.left).toBeCloseTo(rutnat.right - rutnat.left, 0)
  expect(Math.max(...kort.filter((k) => k.top === kort.at(-1)!.top).map((k) => k.right))).toBeCloseTo(rutnat.right, 0)
})

for (const adress of ['/', '/om', '/hem/stationsvagen-12', '/hem/parkallen-31a', '/hem/vintergaloppsgatan-9', '/svep']) {
  test(`bilderna på ${adress} är inte utdragna`, async ({ page }) => {
    await ga(page, adress)
    const utdragna = await page.evaluate(async () => {
      const bilder = [...document.images]
      for (const b of bilder) b.loading = 'eager'
      await Promise.all(bilder.map((b) => b.decode()))
      return bilder
        .filter((b) => b.clientWidth && getComputedStyle(b).objectFit === 'fill')
        .filter((b) => Math.abs(b.clientWidth / b.clientHeight / (b.naturalWidth / b.naturalHeight) - 1) > 0.03)
        .map((b) => `${b.alt || b.src}: ${b.clientWidth}x${b.clientHeight}, ska vara ${b.naturalWidth}x${b.naturalHeight}`)
    })
    expect(utdragna).toEqual([])
  })
}

const GRUPPER = 4
for (let grupp = 0; grupp < GRUPPER; grupp++) {
  test(`ingen text klipps i kanten, del ${grupp + 1}`, async ({ page }) => {
    const alla = ['/', '/hem', '/kvarteret', '/svep', '/salja', '/om', '/sparat', '/konto', ...HEM.map((h) => `/hem/${h.slug}`)]
    const klippt: string[] = []
    for (const adress of alla.filter((_, i) => i % GRUPPER === grupp)) {
      await page.goto(adress, { waitUntil: 'domcontentloaded' })
      const utanfor = await page.evaluate(() => {
        const rullar = (e: Element | null): boolean =>
          !!e && e !== document.body && (/auto|scroll/.test(getComputedStyle(e).overflowX) || rullar(e.parentElement))
        const text = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT)
        const funna: string[] = []
        while (text.nextNode()) {
          const nod = text.currentNode
          if (!nod.textContent?.trim() || rullar(nod.parentElement)) continue
          const yta = document.createRange()
          yta.selectNodeContents(nod)
          const { right, left, width } = yta.getBoundingClientRect()
          if (width > 1 && (right > innerWidth - 8 || left < 8)) funna.push(`${nod.textContent.trim().slice(0, 40)} (${Math.round(right)})`)
        }
        return funna
      })
      klippt.push(...utanfor.map((t) => `${adress}: ${t}`))
    }
    expect(klippt).toEqual([])
  })
}
