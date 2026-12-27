import { defineConfig } from '@playwright/test'

const PORT = 3100
const mobil = (width: number, height: number) => ({ viewport: { width, height }, hasTouch: true, isMobile: true })
const DATOR = { viewport: { width: 1440, height: 900 } }

/** Testerna körs mot den byggda sidan. Kör `npm run build` först. */
export default defineConfig({
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  timeout: 20_000,
  expect: { timeout: 5_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'sv-SE',
    timezoneId: 'Europe/Stockholm',
    // Sätt CHROMIUM_PATH om en webbläsare redan finns installerad.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  projects: [
    { name: 'mobil-360', testDir: 'tests/sida', use: mobil(360, 740) },
    { name: 'mobil-390', testDir: 'tests/sida', use: mobil(390, 844) },
    { name: 'dator-1440', testDir: 'tests/sida', use: DATOR },
    // Mäklarens tester publicerar hem på samma sida. De körs sist, så att de andra kan räkna hemmen i lugn och ro.
    { name: 'maklare-360', testDir: 'tests/maklare', use: mobil(360, 740), dependencies: ['mobil-360', 'mobil-390', 'dator-1440'] },
    { name: 'maklare-1440', testDir: 'tests/maklare', use: DATOR, dependencies: ['mobil-360', 'mobil-390', 'dator-1440'] },
  ],
  webServer: {
    command: `npx next start -H 127.0.0.1 -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
})
