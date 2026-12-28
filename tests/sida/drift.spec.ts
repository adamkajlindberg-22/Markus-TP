import { baraDator, expect, ga, test } from './stod.ts'

test.beforeEach(({}, info) => baraDator(info.project.name))

test('sidan får bara köra och hämta sådant som ligger på den egna adressen', async ({ context, request }) => {
  // En egen flik, eftersom den vanliga får testet att falla när något stoppas.
  const page = await context.newPage()
  const regler = (await request.get('/')).headers()['content-security-policy']
  for (const regel of ["default-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"]) {
    expect(regler).toContain(regel)
  }
  await ga(page, '/hem/boulevarden-27')
  const stoppad = await page.evaluate(
    () =>
      new Promise((klar) => {
        addEventListener('securitypolicyviolation', (e) => klar(e.violatedDirective), { once: true })
        new Image().src = 'https://example.test/spion.gif'
      }),
  )
  expect(stoppad).toBe('img-src')
})

test('hälsokontrollen svarar på om databasen och de schemalagda jobben fungerar', async ({ request }) => {
  const svar = await request.get('/api/halsa')
  expect([svar.status(), await svar.json()]).toEqual([200, { databas: true, jobb: true }])
  expect(svar.headers()['cache-control']).toContain('no-store')
})

test('de schemalagda jobben går inte att starta utifrån', async ({ request }) => {
  for (const nyckel of ['', 'Bearer ', 'Bearer undefined']) {
    expect((await request.get('/api/jobb', { headers: { Authorization: nyckel } })).status()).toBe(404)
  }
})
