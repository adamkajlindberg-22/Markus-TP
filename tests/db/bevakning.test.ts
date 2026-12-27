import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Client } from 'pg'
import { avregistrera, bevakningar, sattBevakning, skickaBevakningar } from '../../lib/bevakning-sql.ts'
import type { Bevakningsbrev } from '../../lib/bevakning.ts'
import { TOMT } from '../../lib/filter.ts'
import { spara, uppgifter } from '../../lib/konto-sql.ts'
import { fyllMedHem, nyKoppling, tillfalligDatabas } from './stod.ts'

const EVA = '00000000-0000-4000-8000-00000000000a'
const ALI = '00000000-0000-4000-8000-00000000000b'
const TABY_PARK = { ...TOMT, a: 'Täby Park' }

let db: Client
let stang: () => Promise<void>
let lada: { till: string; brev: Bevakningsbrev }[]
const skicka = async (till: string, brev: Bevakningsbrev) => void lada.push({ till, brev })

before(async () => {
  ;({ db, stang } = await tillfalligDatabas('bevakning'))
  await fyllMedHem(db)
  await db.query("update listings set publicerad = now() - interval '10 days'")
})
after(() => stang?.())
beforeEach(async () => {
  lada = []
  await db.query("delete from auth.users; delete from listings where slug like 'nytt%'")
  for (const [id, epost] of [[EVA, 'eva@example.test'], [ALI, 'ali@example.test']]) {
    await db.query('insert into auth.users values ($1, $2, now())', [id, epost])
    await db.query('insert into profiles (id) values ($1)', [id])
  }
})

/** Ett hem som publicerades för så här länge sedan. */
const nyttHem = (sedan: string, delar: { slug?: string; omrade?: string; status?: string } = {}) =>
  db.query(
    `insert into listings (slug, titel, omrade, status, boendeform, rum, boarea, publicerad)
     values ($1, 'Nya gatan 1', $2, $3, 'Bostadsrätt', 3, 75, now() - $4::interval)`,
    [delar.slug ?? 'nytt', delar.omrade ?? 'Täby Park', delar.status ?? 'salu', sedan],
  )
const sedanIgar = (id: string) => db.query("update saved_searches set bevakad_fran = now() - interval '1 day' where user_id = $1", [id])
const bevakar = async (id: string, filter = TABY_PARK) => {
  await sattBevakning(db, id, { filter, pa: true })
  await sedanIgar(id)
}

test('ett nytt hem ger exakt ett mejl till rätt person', async () => {
  await bevakar(EVA)
  await bevakar(ALI, { ...TOMT, a: 'Täljö' })
  await nyttHem('20 minutes')
  assert.deepEqual(await skickaBevakningar(db, skicka), { skickade: 1, fel: [] })
  assert.deepEqual(lada.map((x) => x.till), ['eva@example.test'])
  assert.ok(lada[0]!.brev.text.includes('Stämmer med din sökning: Täby Park'))
  await skickaBevakningar(db, skicka)
  assert.equal(lada.length, 1)
})

test('mejlet väntar i 15 minuter, så att ett misstag hinner ångras', async () => {
  await bevakar(EVA)
  await nyttHem('14 minutes')
  await skickaBevakningar(db, skicka)
  assert.equal(lada.length, 0)
  await db.query("update listings set publicerad = null where slug = 'nytt'")
  await skickaBevakningar(db, skicka)
  assert.equal(lada.length, 0)
})

test('ett hem som döljs och publiceras igen ger inget nytt mejl', async () => {
  await bevakar(EVA)
  await nyttHem('20 minutes')
  await skickaBevakningar(db, skicka)
  await db.query("update listings set publicerad = now() - interval '16 minutes' where slug = 'nytt'")
  await skickaBevakningar(db, skicka)
  assert.equal(lada.length, 1)
})

test('hem som redan fanns när bevakningen slogs på ger inget mejl, och sålda hem inte heller', async () => {
  await sattBevakning(db, EVA, { filter: TABY_PARK, pa: true })
  await nyttHem('20 minutes')
  await skickaBevakningar(db, skicka)
  await sedanIgar(EVA)
  await db.query("update listings set status = 'sald' where slug = 'nytt'")
  await skickaBevakningar(db, skicka)
  assert.equal(lada.length, 0)
})

test('flera träffar samtidigt blir ett enda mejl', async () => {
  await bevakar(EVA)
  await sattBevakning(db, EVA, { filter: { ...TOMT, r: '3' }, pa: true })
  await sedanIgar(EVA)
  await nyttHem('20 minutes')
  await nyttHem('18 minutes', { slug: 'nytt-tva' })
  await skickaBevakningar(db, skicka)
  assert.equal(lada.length, 1)
  assert.equal(lada[0]!.brev.amne, '2 nya hem som passar dig')
})

test('hem som liknar det man har gillat kan bevakas', async () => {
  for (const hem of ['boulevarden-46', 'boulevarden-51', 'vintergaloppsgatan-41']) await spara(db, EVA, [{ t: 'svep', hem, d: 'y' }])
  await sattBevakning(db, EVA, { smak: true, pa: true })
  await db.query("update profiles set bevaka_smak_fran = now() - interval '1 day' where id = $1", [EVA])
  await nyttHem('20 minutes')
  await db.query("insert into listing_features (listing_id, egenskap, ordning) select id, 'Balkong', 1 from listings where slug = 'nytt'")
  await skickaBevakningar(db, skicka)
  assert.equal(lada.length, 1)
  assert.match(lada[0]!.brev.text, /Liknar hem du har gillat: .*Täby Park/)
})

test('ett mejl som inte gick iväg skickas nästa gång, och stoppar inte de andra', async () => {
  await bevakar(EVA)
  await bevakar(ALI)
  await nyttHem('20 minutes')
  const strular = async (till: string, brev: Bevakningsbrev) => {
    if (till === 'eva@example.test') throw new Error('mejltjänsten strular')
    await skicka(till, brev)
  }
  const svar = await skickaBevakningar(db, strular)
  assert.deepEqual([svar.skickade, svar.fel.length], [1, 1])
  await skickaBevakningar(db, skicka)
  assert.deepEqual(lada.map((x) => x.till), ['ali@example.test', 'eva@example.test'])
})

test('två servrar samtidigt ger ändå bara ett mejl', async () => {
  await bevakar(EVA)
  await nyttHem('20 minutes')
  const annan = await nyKoppling(db)
  const langsam = async (till: string, brev: Bevakningsbrev) => {
    await new Promise((r) => setTimeout(r, 100))
    await skicka(till, brev)
  }
  await Promise.all([skickaBevakningar(db, langsam), skickaBevakningar(annan, langsam)])
  await annan.end()
  assert.equal(lada.length, 1)
})

test('en adress som inte är bekräftad får inga mejl', async () => {
  await bevakar(EVA)
  await db.query('update auth.users set email_confirmed_at = null where id = $1', [EVA])
  await nyttHem('20 minutes')
  await skickaBevakningar(db, skicka)
  assert.equal(lada.length, 0)
})

test('bevakningen är avstängd tills man slår på den, och går att stänga av', async () => {
  await spara(db, EVA, [{ t: 'sokning', filter: TABY_PARK, pa: true }])
  assert.deepEqual(await bevakningar(db, EVA), { smak: false, sokningar: [] })
  await sattBevakning(db, EVA, { filter: TABY_PARK, pa: true })
  assert.deepEqual(await bevakningar(db, EVA), { smak: false, sokningar: [TABY_PARK] })
  await sattBevakning(db, EVA, { filter: TABY_PARK, pa: false })
  assert.deepEqual(await bevakningar(db, EVA), { smak: false, sokningar: [] })
  // Sökningen finns kvar även när bevakningen är av.
  assert.equal((await spara(db, EVA, [])).searches.length, 1)
})

test('länken i mejlet stänger av allt för rätt person utan inloggning', async () => {
  await bevakar(EVA)
  await sattBevakning(db, EVA, { smak: true, pa: true })
  await bevakar(ALI)
  await nyttHem('20 minutes')
  await skickaBevakningar(db, skicka)
  const { text } = lada.find((x) => x.till === 'eva@example.test')!.brev
  const nyckel = /avregistrera\?n=([0-9a-f-]{36})/.exec(text)![1]!
  assert.equal(await avregistrera(db, nyckel), true)
  assert.deepEqual(await bevakningar(db, EVA), { smak: false, sokningar: [] })
  assert.equal((await bevakningar(db, ALI)).sokningar.length, 1)
  assert.equal(await avregistrera(db, nyckel), true)
  assert.equal(await avregistrera(db, '99999999-0000-4000-8000-000000000000'), false)
})

test('ingen kan slå på eller läsa någon annans bevakning', async () => {
  await bevakar(EVA)
  await db.query('begin')
  await db.query('set local role authenticated')
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: ALI })])
  assert.equal((await db.query('update saved_searches set bevakning = false')).rowCount, 0)
  assert.equal((await db.query('update profiles set bevaka_smak_fran = now() where id = $1', [EVA])).rowCount, 0)
  assert.equal((await db.query('select * from watch_mails')).rowCount, 0)
  await db.query('rollback')
})

test('mejlen som skickats följer med när man laddar ner sina uppgifter', async () => {
  await bevakar(EVA)
  await nyttHem('20 minutes')
  await skickaBevakningar(db, skicka)
  const u = await uppgifter(db, EVA)
  assert.deepEqual(u.bevakningsmejl.map((x: { hem: string }) => x.hem), ['Nya gatan 1'])
  assert.equal(u.bevakarSmak, false)
})
