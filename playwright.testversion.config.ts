import { defineConfig } from '@playwright/test'
import grund from './playwright.config.ts'

const ADRESS = 'http://127.0.0.1:3200/Markus-TP/'

/** Provar testversionen i mappen testversion/. Kör `npm run testversion` först. */
export default defineConfig({
  ...grund,
  testDir: 'tests/testversion',
  use: { ...grund.use, baseURL: ADRESS },
  projects: [
    { name: 'mobil-360', use: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true } },
    { name: 'dator-1440', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: { command: 'node tests/testversion/pages-server.ts testversion /Markus-TP 3200', url: ADRESS, reuseExistingServer: !process.env.CI },
})
