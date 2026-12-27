import { randomUUID } from 'node:crypto'
import { test as bas, expect, type Page } from '@playwright/test'
import { HEM } from '../stod/hem.ts'

export { expect, HEM }

/** Varje test är en egen avsändare, så att gränsen för antal försök inte slår till mellan testerna. */
export const nyAvsandare = () => ({ 'x-forwarded-for': `2001:db8::${randomUUID().slice(0, 4)}:${randomUUID().slice(0, 4)}` })

/** Alla tester faller om sidan kastar ett fel eller om något inte går att hämta. */
export const test = bas.extend<{ vakt: void; natavbrott: boolean }>({
  /** Sätts av de tester som själva bryter nätet. */
  natavbrott: [false, { option: true }],
  extraHTTPHeaders: async ({}, use) => use(nyAvsandare()),
  vakt: [
    async ({ page, natavbrott }, use) => {
      const fel: string[] = []
      page.on('pageerror', (e) => fel.push(`sidfel: ${e.message}`))
      page.on('console', (m) => {
        // Webbläsaren skriver själv ut svar som 401 och 429. De testerna kontrollerar beskedet på sidan.
        if (natavbrott && /net::ERR_(CONNECTION_RESET|INTERNET_DISCONNECTED)/.test(m.text())) return
        if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) fel.push(`konsol: ${m.text()}`)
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

export const nyEpost = () => `test-${randomUUID().slice(0, 13)}@example.test`

const INKORG = 'http://127.0.0.1:54324/api/v1'
type Mejl = { till: string; svara: string[]; amne: string; text: string; html: string }

/** Väntar in mejl i den lokala testinkorgen. Sök på mottagare eller text, senaste först. */
export async function mejlen(sok: string, minst = 1): Promise<Mejl[]> {
  let traffar: { ID: string }[] = []
  await expect
    .poll(async () => {
      const svar = await fetch(`${INKORG}/search?query=${encodeURIComponent(sok)}`)
      traffar = ((await svar.json()) as { messages: { ID: string }[] }).messages
      return traffar.length
    }, { message: `mejl som matchar ${sok}` })
    .toBeGreaterThanOrEqual(minst)
  return Promise.all(
    traffar.map(async ({ ID }) => {
      const m = await (await fetch(`${INKORG}/message/${ID}`)).json()
      return { till: m.To[0].Address, svara: m.ReplyTo.map((x: { Address: string }) => x.Address), amne: m.Subject, text: m.Text, html: m.HTML }
    }),
  )
}

export async function inloggningsmejl(epost: string, nummer = 1) {
  const [senaste] = await mejlen(`to:"${epost}"`, nummer)
  const lank = /href="([^"]+)"/.exec(senaste!.html)![1]!.replaceAll('&amp;', '&')
  return { ...senaste!, kod: />(\d{6})</.exec(senaste!.html)![1]!, lank: new URL(lank).pathname + new URL(lank).search }
}

/** Loggar in med koden i mejlet och väntar tills det sparade är hämtat. */
export async function loggaIn(page: Page, epost: string, nummer = 1) {
  await ga(page, '/logga-in')
  await page.getByLabel('Mejladress').fill(epost)
  await page.getByRole('button', { name: 'Skicka inloggningsmejl' }).click()
  await page.getByLabel('Kod').fill((await inloggningsmejl(epost, nummer)).kod)
  await page.getByRole('main').getByRole('button', { name: 'Logga in' }).click()
  await expect(page).toHaveURL('/konto')
  await expect(page.getByText(`Inloggad som ${epost}`)).toBeVisible()
}

/** Väntar tills alla ändringar har kommit fram till kontot. */
export const synkat = (page: Page) =>
  expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('lindhe-konto') ?? '{}').ko), { message: 'ändringar som väntar' }).toEqual([])
