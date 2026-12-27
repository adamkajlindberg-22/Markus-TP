import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Client } from 'pg'
import { fyllMedHem, tillfalligDatabas } from './stod.ts'

const EVA = '00000000-0000-4000-8000-00000000000a'
const ALI = '00000000-0000-4000-8000-00000000000b'
const MARKUS = '00000000-0000-4000-8000-00000000000c'
const EGNA = ['profiles', 'saved_listings', 'swipes', 'saved_searches']

let db: Client
let stang: () => Promise<void>
let hem: string

/** Kör frågan inloggad som någon, på samma sätt som sidan gör, och ångrar allt efteråt. */
async function som(vem: string | null, sql: string, varden: unknown[] = []) {
  await db.query('begin')
  try {
    await db.query(`set local role ${vem ? 'authenticated' : 'anon'}`)
    await db.query("select set_config('request.jwt.claims', $1, true)", [vem ? JSON.stringify({ sub: vem }) : ''])
    return await db.query(sql, varden)
  } finally {
    await db.query('rollback')
  }
}
const nekas = (vem: string | null, sql: string, varden?: unknown[]) =>
  assert.rejects(som(vem, sql, varden), /permission denied|row-level security/, sql)

before(async () => {
  ;({ db, stang } = await tillfalligDatabas('behorighet'))
  await fyllMedHem(db)
  hem = (await db.query("select id from listings where slug = 'boulevarden-51'")).rows[0].id
})
after(() => stang?.())

beforeEach(async () => {
  await db.query('truncate leads, intern.forsok; delete from auth.users')
  for (const [id, epost] of [[EVA, 'eva@example.test'], [ALI, 'ali@example.test'], [MARKUS, 'agent@example.test']]) {
    await db.query('insert into auth.users values ($1, $2, now())', [id, epost])
    await db.query('insert into profiles (id, namn, roll) values ($1, $2, $3)', [id, epost!.split('@')[0], id === MARKUS ? 'agent' : 'besokare'])
    await db.query("insert into saved_listings (user_id, listing_id, sparad, anteckning) values ($1, $2, now(), 'hemligt')", [id, hem])
    await db.query('insert into swipes (user_id, listing_id, gillar) values ($1, $2, true)', [id, hem])
    await db.query(`insert into saved_searches (user_id, filter) values ($1, '{"a":"Täby Park"}')`, [id])
  }
  for (const [id, vem, epost] of [
    ['10000000-0000-4000-8000-000000000001', EVA, 'eva@example.test'],
    ['10000000-0000-4000-8000-000000000002', null, 'EVA@example.test'],
    ['10000000-0000-4000-8000-000000000003', ALI, 'ali@example.test'],
  ]) {
    await db.query(
      `insert into leads (id, typ, user_id, namn, epost, meddelande, samtycke) values ($1, 'fraga', $2, 'Någon', $3, 'Hej', now())`,
      [id, vem, epost],
    )
  }
})

for (const tabell of EGNA) {
  const agare = tabell === 'profiles' ? 'id' : 'user_id'

  test(`${tabell}: var och en ser bara sitt eget`, async () => {
    for (const vem of [EVA, ALI, MARKUS]) {
      const { rows } = await som(vem, `select ${agare} as agare from ${tabell}`)
      assert.deepEqual(rows, [{ agare: vem }])
    }
    await nekas(null, `select * from ${tabell}`)
  })

  test(`${tabell}: ingen kan ändra eller radera någon annans rad`, async () => {
    const andring = { profiles: "namn = 'x'", saved_listings: "anteckning = 'x'", swipes: 'gillar = false', saved_searches: "filter = '{}'" }[tabell]
    for (const sql of [`update ${tabell} set ${andring} where ${agare} = $1`, `delete from ${tabell} where ${agare} = $1`]) {
      if (tabell === 'profiles' && sql.startsWith('delete')) await nekas(EVA, sql, [ALI])
      else assert.equal((await som(EVA, sql, [ALI])).rowCount, 0, sql)
      await nekas(null, sql, [ALI])
    }
  })
}

test('ingen kan lägga in något i någon annans namn eller flytta sin rad till någon annan', async () => {
  const annat = (await db.query("select id from listings where slug = 'parkallen-13'")).rows[0].id
  await nekas(EVA, 'insert into saved_listings (user_id, listing_id, sparad) values ($1, $2, now())', [ALI, annat])
  await nekas(EVA, 'insert into swipes (user_id, listing_id, gillar) values ($1, $2, true)', [ALI, annat])
  await nekas(EVA, `insert into saved_searches (user_id, filter) values ($1, '{}')`, [ALI])
  await nekas(EVA, `insert into profiles (id, namn) values ('00000000-0000-4000-8000-00000000000d', 'x')`)
  await nekas(EVA, 'update saved_listings set user_id = $1', [ALI])
  await nekas(EVA, 'update swipes set user_id = $1', [ALI])
})

test('ingen kan göra sig själv till agent', async () => {
  await nekas(EVA, "update profiles set roll = 'agent'")
  await db.query('delete from profiles where id = $1', [EVA])
  await nekas(EVA, "insert into profiles (id, roll) values ($1, 'agent')", [EVA])
  await som(EVA, "insert into profiles (id, namn) values ($1, 'Eva')", [EVA])
})

test('bara agenten når leads, och bara status går att ändra', async () => {
  await nekas(null, 'select * from leads')
  assert.equal((await som(EVA, 'select * from leads')).rowCount, 0)
  assert.equal((await som(EVA, "update leads set status = 'klar'")).rowCount, 0)
  assert.equal((await som(MARKUS, 'select * from leads')).rowCount, 3)
  assert.equal((await som(MARKUS, "update leads set status = 'kontaktad'")).rowCount, 3)
  await nekas(MARKUS, "update leads set meddelande = 'x'")
  for (const vem of [null, EVA, MARKUS]) {
    await nekas(vem, 'delete from leads')
    await nekas(vem, `insert into leads (id, typ, namn, epost, meddelande, samtycke) values (gen_random_uuid(), 'fraga', 'x', 'x@x.se', 'x', now())`)
  }
})

test('en anmälan kräver namn, kontaktväg, meddelande och samtycke', async () => {
  const lagg = (falt: Record<string, string | null>) => {
    const v = { namn: 'Eva', epost: 'eva@example.test', telefon: null, meddelande: 'Hej', samtycke: 'now()', typ: 'fraga', ...falt }
    return db.query(
      'insert into leads (id, typ, namn, epost, telefon, meddelande, samtycke) values (gen_random_uuid(), $1, $2, $3, $4, $5, $6)',
      [v.typ, v.namn, v.epost, v.telefon, v.meddelande, v.samtycke],
    )
  }
  await lagg({})
  await lagg({ epost: null, telefon: '070-000 00 00' })
  const trasiga: Record<string, string | null>[] = [{ namn: ' ' }, { epost: null }, { meddelande: '' }, { samtycke: null }, { typ: 'annat' }]
  for (const fel of trasiga) {
    await assert.rejects(lagg(fel), /violates/, JSON.stringify(fel))
  }
})

test('var och en får ut sina egna anmälningar, även de som skickats utan inloggning', async () => {
  const mina = async (vem: string) => (await som(vem, 'select id from intern.mina_anmalningar()')).rows.map((r) => r.id.at(-1)).sort()
  assert.deepEqual(await mina(EVA), ['1', '2'])
  assert.deepEqual(await mina(ALI), ['3'])
  await nekas(null, 'select * from intern.mina_anmalningar()')
})

test('en inloggads anmälan syns inte för den vars adress råkar stå i den', async () => {
  await db.query("update leads set epost = 'eva@example.test' where user_id = $1", [ALI])
  const { rows } = await som(EVA, 'select id from intern.mina_anmalningar()')
  assert.deepEqual(rows.map((r) => r.id.at(-1)).sort(), ['1', '2'])
})

test('en adress som inte är bekräftad ger inte tillgång till andras anmälningar', async () => {
  await db.query('update auth.users set email_confirmed_at = null where id = $1', [EVA])
  const { rows } = await som(EVA, 'select id from intern.mina_anmalningar()')
  assert.deepEqual(rows.map((r) => r.id.at(-1)), ['1'])
})

test('den som raderar sitt konto får bort allt, och ingen annan påverkas', async () => {
  await db.query('begin')
  await db.query('set local role authenticated')
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: EVA })])
  await db.query('select intern.radera_mitt_konto()')
  await db.query('commit')
  for (const tabell of [...EGNA, 'leads']) {
    const { rows } = await db.query(`select * from ${tabell}`)
    assert.ok(!/eva@|0000000a/i.test(JSON.stringify(rows)), tabell)
    assert.equal(rows.length, tabell === 'leads' ? 1 : 2, tabell)
  }
  assert.equal((await db.query('select * from auth.users')).rowCount, 2)
  await nekas(null, 'select intern.radera_mitt_konto()')
})

test('försöksgränsen släpper igenom ett visst antal och öppnar igen efter fönstret', async () => {
  const prova = async (nyckel = 'a') => (await db.query("select intern.prova($1, 2, '1 hour') as ok", [nyckel])).rows[0].ok
  assert.deepEqual([await prova(), await prova(), await prova(), await prova('b')], [true, true, false, true])
  await db.query("update intern.forsok set start = now() - interval '61 minutes'")
  assert.equal(await prova(), true)
  await db.query("update intern.forsok set start = now() - interval '25 hours'")
  await prova('c')
  assert.deepEqual((await db.query('select nyckel from intern.forsok')).rows, [{ nyckel: 'c' }], 'gamla försök städas bort')
  for (const vem of [null, EVA, MARKUS]) {
    await nekas(vem, "select intern.prova('a', 2, '1 hour')")
    await nekas(vem, 'select * from intern.forsok')
  }
})

test('alla tabeller har radbaserad behörighet påslagen', async () => {
  const { rows } = await db.query(
    `select n.nspname || '.' || c.relname as tabell from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname in ('public', 'intern') and c.relkind = 'r' and not c.relrowsecurity`,
  )
  assert.deepEqual(rows, [])
})

test('ett hem som någon har sparat går inte att radera av misstag', async () => {
  await assert.rejects(db.query('delete from listings where id = $1', [hem]), /foreign key/)
})
