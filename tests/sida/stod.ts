import { test as bas, expect, type Page } from '@playwright/test'
import { HEM } from '../stod/hem.ts'

export { expect, HEM }

/** Alla tester faller om sidan kastar ett fel eller om något inte går att hämta. */
export const test = bas.extend<{ vakt: void }>({
  vakt: [
    async ({ page }, use) => {
      const fel: string[] = []
      page.on('pageerror', (e) => fel.push(`sidfel: ${e.message}`))
      page.on('console', (m) => {
        if (m.type() === 'error' && !m.text().includes('404')) fel.push(`konsol: ${m.text()}`)
      })
      page.on('response', (r) => {
        if (r.status() >= 500) fel.push(`${r.status()} ${r.url()}`)
      })
      await use()
      expect(fel).toEqual([])
    },
    { auto: true },
  ],
})

export const baraDator = (namn: string) => test.skip(namn !== 'dator-1440', 'Räcker att prova i en bredd')

export const minnet = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('lindhe-v1') ?? '{}') as Record<string, any>)

export const medMinne = (page: Page, minne: object) =>
  page.addInitScript((m) => {
    if (!sessionStorage.getItem('satt')) {
      localStorage.setItem('lindhe-v1', JSON.stringify(m))
      sessionStorage.setItem('satt', '1')
    }
  }, minne)

/** Väntar tills sidan svarar på klick. */
export const redo = (page: Page) =>
  page.waitForFunction(() =>
    [...document.querySelectorAll('.top a, main a, main button')].every((e) => Object.keys(e).some((k) => k.startsWith('__reactProps'))),
  )

export const ga = async (page: Page, adress: string) => {
  const svar = await page.goto(adress)
  await redo(page)
  return svar
}

/** Priser och tal har hårda mellanslag. Här jämförs de som vanliga. */
export const slat = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim()
