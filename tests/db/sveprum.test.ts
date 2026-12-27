import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Client } from 'pg'
import { gaMed, lamnaRum, oppnaRum, skapaRum, stadaRum, svepaIRum, type Rum } from '../../lib/sveprum-sql.ts'
import { fyllMedHem, nyKoppling, tillfalligDatabas } from './stod.ts'

const [A, B, C] = ['nyckel-a', 'nyckel-b', 'nyckel-c']
const [ETT, TVA, TRE] = ['boulevarden-51', 'boulevarden-46', 'stationsvagen-12']

let db: Client
let stang: () => Promise<void>

before(async () => {
  ;({ db, stang } = await tillfalligDatabas('sveprum'))
  await fyllMedHem(db)
})
after(() => stang?.())
beforeEach(async () => {
  await db.query("truncate swipe_rooms cascade; update listings set publicerad = now() - interval '1 day', status = 'salu' where slug in ('boulevarden-51', 'boulevarden-46')")
})

const rummet = async (kod: string, vem: string): Promise<Rum> => {
  const svar = await oppnaRum(db, kod, vem)
  assert.equal(svar.lage, 'med')
  return (svar as { rum: Rum }).rum
}
const tva = async () => {
  const kod = await skapaRum(db, A)
  assert.equal((await gaMed(db, kod, B)).lage, 'med')
  return kod
}

test('båda får en egen ordning på hemmen, och ingen får veta den andras', async () => {
  const kod = await tva()
  const [a, b] = [await rummet(kod, A), await rummet(kod, B)]
  assert.notEqual(a.ordning, b.ordning)
  assert.equal((await rummet(kod, A)).ordning, a.ordning)
  assert.ok(!JSON.stringify(a).includes(b.ordning))
})

test('den som skapar rummet är med, och den andra kommer in först när den själv väljer det', async () => {
  const kod = await skapaRum(db, A)
  assert.match(kod, /^[a-z0-9]{12}$/)
  assert.equal((await rummet(kod, A)).antal, 1)
  assert.deepEqual(await oppnaRum(db, kod, B), { lage: 'ledig' })
  assert.deepEqual(await oppnaRum(db, kod, null), { lage: 'ledig' })
  assert.equal((await gaMed(db, kod, B)).lage, 'med')
  assert.equal((await rummet(kod, A)).antal, 2)
})

test('en tredje person kommer inte in, inte ens om två försöker samtidigt', async () => {
  const kod = await skapaRum(db, A)
  const annan = await nyKoppling(db)
  const svar = await Promise.all([gaMed(db, kod, B), gaMed(annan, kod, C)])
  await annan.end()
  assert.deepEqual(svar.map((s) => s.lage).sort(), ['full', 'med'])
  assert.equal((await oppnaRum(db, kod, 'nyckel-d')).lage, 'full')
})

test('samma person kan öppna länken flera gånger utan att ta en plats till', async () => {
  const kod = await skapaRum(db, A)
  await gaMed(db, kod, A)
  assert.equal((await rummet(kod, A)).antal, 1)
})

test('ett hem som båda gillar visas för båda, det senaste först', async () => {
  const kod = await tva()
  await svepaIRum(db, kod, A, ETT, 'y')
  await svepaIRum(db, kod, A, TVA, 'y')
  assert.deepEqual((await rummet(kod, B)).gemensamma, [])
  await svepaIRum(db, kod, B, TVA, 'y')
  await svepaIRum(db, kod, B, ETT, 'y')
  for (const vem of [A, B]) assert.deepEqual((await rummet(kod, vem)).gemensamma, [ETT, TVA])
})

test('ingen får veta vad den andra har svept, bara vad båda gillar', async () => {
  const kod = await tva()
  const fore = await rummet(kod, B)
  await svepaIRum(db, kod, A, ETT, 'n')
  await svepaIRum(db, kod, A, TVA, 'y')
  await svepaIRum(db, kod, A, TRE, 'n')
  assert.deepEqual(await rummet(kod, B), fore)
  // Inte heller när B själv gillar hemmet som A sa nej till.
  await svepaIRum(db, kod, B, ETT, 'y')
  const { gemensamma, mina } = await rummet(kod, B)
  assert.deepEqual({ gemensamma, mina }, { gemensamma: [], mina: { [ETT]: 'y' } })
})

test('ett ångrat svep tar bort träffen', async () => {
  const kod = await tva()
  await svepaIRum(db, kod, A, ETT, 'y')
  await svepaIRum(db, kod, B, ETT, 'y')
  await svepaIRum(db, kod, B, ETT, null)
  assert.deepEqual((await rummet(kod, A)).gemensamma, [])
  assert.deepEqual((await rummet(kod, B)).mina, {})
})

test('den som inte är med i rummet kan inte svepa där', async () => {
  const kod = await tva()
  assert.deepEqual(await svepaIRum(db, kod, C, ETT, 'y'), { lage: 'full' })
  assert.equal((await db.query('select count(*)::int as n from swipe_room_votes')).rows[0].n, 0)
})

test('hem som inte längre är till salu finns inte bland träffarna', async () => {
  const kod = await tva()
  for (const vem of [A, B]) for (const h of [ETT, TVA]) await svepaIRum(db, kod, vem, h, 'y')
  await db.query("update listings set status = 'sald' where slug = $1", [ETT])
  await db.query('update listings set publicerad = null where slug = $1', [TVA])
  assert.deepEqual((await rummet(kod, A)).gemensamma, [])
})

test('rummet upphör efter 30 dagar och städas bort med allt innehåll', async () => {
  const kod = await tva()
  await svepaIRum(db, kod, A, ETT, 'y')
  const dagar = (await db.query("select extract(day from giltig_till - now())::int as d from swipe_rooms")).rows[0].d
  assert.ok(dagar === 29 || dagar === 30)
  await stadaRum(db)
  assert.equal((await oppnaRum(db, kod, A)).lage, 'med')
  await db.query("update swipe_rooms set giltig_till = now() - interval '1 second'")
  for (const svar of [await oppnaRum(db, kod, A), await gaMed(db, kod, C), await svepaIRum(db, kod, A, TVA, 'y')]) assert.deepEqual(svar, { lage: 'borta' })
  await stadaRum(db)
  for (const t of ['swipe_rooms', 'swipe_room_members', 'swipe_room_votes']) assert.equal((await db.query(`select count(*)::int as n from ${t}`)).rows[0].n, 0, t)
})

test('den som lämnar tar med sig sina svep, och rummet försvinner när det är tomt', async () => {
  const kod = await tva()
  await svepaIRum(db, kod, A, ETT, 'y')
  await svepaIRum(db, kod, B, ETT, 'y')
  await lamnaRum(db, kod, A)
  assert.deepEqual((await rummet(kod, B)).gemensamma, [])
  assert.equal((await gaMed(db, kod, C)).lage, 'med')
  await lamnaRum(db, kod, B)
  await lamnaRum(db, kod, C)
  assert.deepEqual(await oppnaRum(db, kod, B), { lage: 'borta' })
})

test('rummen går inte att läsa eller ändra förbi servern', async () => {
  await tva()
  for (const roll of ['anon', 'authenticated']) {
    for (const t of ['swipe_rooms', 'swipe_room_members', 'swipe_room_votes']) {
      for (const sql of [`select * from ${t}`, `delete from ${t}`]) {
        await db.query('begin')
        await db.query(`set local role ${roll}`)
        await assert.rejects(db.query(sql), /permission denied/, `${roll}: ${sql}`)
        await db.query('rollback')
      }
    }
  }
})
