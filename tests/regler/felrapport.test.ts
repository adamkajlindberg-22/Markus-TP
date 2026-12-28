import { afterEach, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { handelse, lasDsn, loggrader, tvatta } from '../../lib/felrapport.ts'
import { glomSkickade, larma } from '../../lib/larm.ts'

test('personuppgifter tvättas bort ur felen', () => {
  assert.equal(tvatta('Mejlet till anna.b@example.test studsade'), 'Mejlet till [mejl] studsade')
  assert.equal(tvatta('Ring 070-123 45 67 eller +46 70 123 45 67'), 'Ring [nummer] eller [nummer]')
  assert.equal(tvatta('user 00000000-0000-4000-8000-00000000000a saknas'), 'user [id] saknas')
  assert.equal(tvatta('GET https://a.test/x?epost=a#b misslyckades'), 'GET https://a.test/x misslyckades')
  assert.equal(tvatta('invalid input syntax for type integer: "Anna"'), 'invalid input syntax for type integer: […]')
  assert.equal(tvatta(`Unexpected token 'h', "hej jag heter Anna" is not valid JSON`), `Unexpected token 'h', […] is not valid JSON`)
  assert.equal(tvatta('duplicate key value violates unique constraint "leads_pkey"'), 'duplicate key value violates unique constraint "leads_pkey"')
  assert.equal(tvatta('GET /api/svep/abcdefghjkmn gav 500'), 'GET /api/svep/[kod] gav 500')
  assert.equal(tvatta('Klockan 17.30 den 2027-01-10 svarade servern 503'), 'Klockan 17.30 den 2027-01-10 svarade servern 503')
  assert.ok(tvatta('x'.repeat(2000)).length <= 400)
})

test('rapporten säger vad som gick fel och var, men bara det', () => {
  const fel = Object.assign(new TypeError('Kunde inte läsa 08-123 456 78', { cause: new Error('connect ECONNREFUSED') }), { code: '23505', detail: 'Key (epost)=(a@b.se)', parameters: ['Anna'] })
  fel.stack = `TypeError: Kunde inte läsa\n    at spara (/srv/app/.next/server/chunks/a.js:12:34)\n    at async POST (file:///srv/app/lib/konto-sql.ts:5:6?x=1)\n    at node:internal/process/task_queues:95:5`
  const h = handelse('Kontot gick inte att spara', fel, { sida: '/api/konto' })
  assert.match(h.event_id, /^[0-9a-f]{32}$/)
  assert.deepEqual([h.level, h.platform, h.transaction, h.tags], ['error', 'node', '/api/konto', { vad: 'Kontot gick inte att spara', kod: '23505' }])
  // Sentry vill ha orsaken först och det yttersta felet sist, och raderna i stacken i samma ordning.
  assert.deepEqual(h.exception.values.map((v) => [v.type, v.value]), [
    ['Error', 'connect ECONNREFUSED'],
    ['TypeError', 'Kontot gick inte att spara: Kunde inte läsa [nummer]'],
  ])
  assert.deepEqual(h.exception.values[1]!.stacktrace!.frames, [
    { function: 'POST', filename: 'lib/konto-sql.ts', lineno: 5, colno: 6, in_app: true },
    { function: 'spara', filename: '.next/server/chunks/a.js', lineno: 12, colno: 34, in_app: true },
  ])
  assert.doesNotMatch(JSON.stringify(h), /Anna|a@b\.se|123 456/)
  assert.equal(handelse('Något', 'bara text').exception.values[0]!.value, 'Något: bara text')
  assert.equal(handelse('Något', undefined).exception.values[0]!.value, 'Något')
})

test('koden till ett sveprum följer inte med, varken som sida eller i stacken', () => {
  const fel = new Error('trasig')
  fel.stack = 'Error: trasig\n    at f (https://a.test/svep/abcdefghjkmn:10:2)'
  assert.doesNotMatch(JSON.stringify(handelse('Fel', fel, { sida: '/svep/abcdefghjkmn' })) + loggrader(fel), /abcdefghjkmn/)
})

test('serverns logg får fel, kod och plats, men inte databasens rad med personuppgifter', () => {
  const fel = Object.assign(new Error('new row violates check constraint "leads_check"', { cause: new Error('till anna@example.test') }), {
    code: '23514', detail: 'Failing row contains (Anna, anna@example.test).',
  })
  fel.stack = 'Error: anna@example.test\n    at spara (/srv/app/lib/a.ts:1:2)'
  const logg = loggrader(fel)
  assert.match(logg, /^Error 23514: new row violates check constraint "leads_check"\n {2}at spara \(lib\/a\.ts:1:2\)/)
  assert.match(logg, /Orsak: Error: till \[mejl\]/)
  assert.doesNotMatch(logg, /nna@|Failing/)
  assert.equal(loggrader('hej a@b.se'), 'hej [mejl]')
})

test('adressen dit rapporterna skickas måste vara krypterad', () => {
  assert.deepEqual(lasDsn('https://nyckel@o1.ingest.de.sentry.io/42'), { dsn: 'https://nyckel@o1.ingest.de.sentry.io/42', till: 'https://o1.ingest.de.sentry.io/api/42/envelope/' })
  assert.equal(lasDsn('http://nyckel@127.0.0.1:9/7')?.till, 'http://127.0.0.1:9/api/7/envelope/')
  for (const fel of [undefined, '', 'nej', 'http://nyckel@exempel.se/1', 'https://exempel.se/1', 'https://nyckel@exempel.se/']) assert.equal(lasDsn(fel), null)
})

let server: Server
let mottaget: string[]
const tyst = console.error
beforeEach(async () => {
  mottaget = []
  console.error = () => {}
  server = createServer(async (fraga, svar) => {
    const delar: Buffer[] = []
    for await (const d of fraga) delar.push(d as Buffer)
    mottaget.push(`${fraga.method} ${fraga.url} ${fraga.headers['content-type']}\n${Buffer.concat(delar).toString()}`)
    svar.end('{}')
  })
  await new Promise<void>((klar) => server.listen(0, '127.0.0.1', klar))
  process.env.SENTRY_DSN = `http://nyckel@127.0.0.1:${(server.address() as AddressInfo).port}/7`
  glomSkickade()
})
afterEach(async () => {
  console.error = tyst
  delete process.env.SENTRY_DSN
  server.closeAllConnections()
  await new Promise((klar) => server.close(klar))
})

test('ett larm skickas som ett kuvert som Sentry förstår', async () => {
  await larma('Hämtningen misslyckades', new Error('trasig'))
  assert.equal(mottaget.length, 1)
  const [rad, huvud, del, innehall] = mottaget[0]!.split('\n')
  assert.equal(rad, 'POST /api/7/envelope/ application/x-sentry-envelope')
  assert.equal(JSON.parse(huvud!).dsn, process.env.SENTRY_DSN)
  assert.deepEqual(JSON.parse(del!), { type: 'event' })
  assert.equal(JSON.parse(innehall!).event_id, JSON.parse(huvud!).event_id)
})

test('samma fel om och om igen skickas bara en gång, men ett annat fel kommer fram', async () => {
  for (let i = 0; i < 5; i++) await larma('Databasen svarar inte', new Error('nere'))
  await larma('Databasen svarar inte', new Error('något annat'))
  assert.equal(mottaget.length, 2)
})

test('utan nyckel skickas inget, och en mottagare som är nere stör inte', async () => {
  const { SENTRY_DSN } = process.env
  delete process.env.SENTRY_DSN
  await larma('Fel', new Error('a'))
  assert.equal(mottaget.length, 0)
  process.env.SENTRY_DSN = 'http://nyckel@127.0.0.1:9/7'
  await larma('Fel', new Error('b'))
  process.env.SENTRY_DSN = SENTRY_DSN
})
