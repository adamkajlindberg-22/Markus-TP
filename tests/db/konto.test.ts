import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { Client } from 'pg'
import { TOMT } from '../../lib/filter.ts'
import { andringar, type Andring } from '../../lib/konto.ts'
import { flytta, raderaKonto, spara, uppgifter } from '../../lib/konto-sql.ts'
import { TOMT_MINNE, type Minne } from '../../lib/minne.ts'
import { fyllMedHem, tillfalligDatabas } from './stod.ts'

const EVA = '00000000-0000-4000-8000-00000000000a'
const ALI = '00000000-0000-4000-8000-00000000000b'
const [A, B, C] = ['boulevarden-51', 'parkallen-13', 'stationsvagen-12'] as const
const PROF = { name: 'Eva', rmin: '3', max: '', area: 'Täby Park', when: '', feats: ['Balkong'] }

let db: Client
let stang: () => Promise<void>
const m = (d: Partial<Minne>): Minne => ({ ...TOMT_MINNE, ...d })

before(async () => {
  ;({ db, stang } = await tillfalligDatabas('konto'))
  await fyllMedHem(db)
})
after(() => stang?.())
beforeEach(async () => {
  await db.query('truncate leads; delete from auth.users')
  await db.query("insert into auth.users values ($1, 'eva@example.test', now()), ($2, 'ali@example.test', now())", [EVA, ALI])
})

test('ett nytt konto är tomt', async () => {
  assert.deepEqual(await spara(db, EVA, []), { saved: [], notes: {}, liked: [], nope: [], prof: null, searches: [] })
})

test('allt som sparas kommer tillbaka i samma ordning', async () => {
  const har = m({
    saved: [C, A],
    notes: { [A]: 'Fin utsikt', [B]: 'Bara en anteckning' },
    liked: [A, C],
    nope: [B],
    prof: PROF,
    searches: [{ ...TOMT, r: '3' }, { ...TOMT, a: 'Täby Park' }],
  })
  const { cmp: _c, log: _l, ...vantat } = har
  assert.deepEqual(await spara(db, EVA, andringar(TOMT_MINNE, har)), vantat)
  assert.deepEqual(await spara(db, EVA, andringar(TOMT_MINNE, har)), vantat, 'samma ändringar en gång till')
  const tomt = await spara(db, EVA, andringar(har, TOMT_MINNE))
  assert.deepEqual(tomt, await spara(db, ALI, []))
  assert.equal((await db.query('select * from saved_listings')).rowCount, 0)
})

test('anteckningen finns kvar när hemmet tas bort från Sparat, och tvärtom', async () => {
  await spara(db, EVA, [{ t: 'sparat', hem: A, pa: true }, { t: 'anteckning', hem: A, text: 'Hej' }])
  const utan = await spara(db, EVA, [{ t: 'sparat', hem: A, pa: false }])
  assert.deepEqual([utan.saved, utan.notes], [[], { [A]: 'Hej' }])
  await spara(db, EVA, [{ t: 'sparat', hem: A, pa: true }])
  const tom = await spara(db, EVA, [{ t: 'anteckning', hem: A, text: '' }])
  assert.deepEqual([tom.saved, tom.notes], [[A], {}])
})

test('två enheter som ändrar olika saker skriver inte över varandra', async () => {
  await spara(db, EVA, [{ t: 'sparat', hem: A, pa: true }])
  await spara(db, EVA, [{ t: 'anteckning', hem: A, text: 'Från mobilen' }])
  const efter = await spara(db, EVA, [{ t: 'sparat', hem: B, pa: true }])
  assert.deepEqual([efter.saved, efter.notes], [[B, A], { [A]: 'Från mobilen' }])
})

test('hem som inte finns hoppas över utan fel', async () => {
  const efter = await spara(db, EVA, ['sparat', 'anteckning', 'svep'].map((t) => ({ t, hem: 'finns-inte', pa: true, text: 'x', d: 'y' }) as Andring))
  assert.deepEqual([efter.saved, efter.notes, efter.liked], [[], {}, []])
})

test('går något fel sparas ingenting, och kopplingen går att använda igen', async () => {
  const trasig = { t: 'anteckning', hem: A, text: 'x'.repeat(20_001) } as Andring
  await assert.rejects(spara(db, EVA, [{ t: 'sparat', hem: A, pa: true }, trasig]), /violates check/)
  assert.deepEqual((await spara(db, EVA, [])).saved, [])
  assert.equal((await db.query('select current_user')).rows[0].current_user, 'postgres')
})

test('flytten slår ihop, svarar med resultatet och går att göra om', async () => {
  await spara(db, EVA, andringar(TOMT_MINNE, m({ saved: [A], notes: { [A]: 'Datorn' }, prof: PROF })))
  const har = m({ saved: [B], notes: { [A]: 'Mobilen' }, prof: { ...PROF, rmin: '2' } })
  const ett = await flytta(db, EVA, har)
  assert.deepEqual(ett.minne.saved, [B, A])
  assert.deepEqual(ett.minne.notes, { [A]: 'Datorn\n\nMobilen' })
  assert.deepEqual([ett.minne.prof, ett.behollKontots], [PROF, true])
  assert.deepEqual((await flytta(db, EVA, har)).minne, ett.minne)
  assert.deepEqual((await spara(db, ALI, [])).saved, [])
})

test('två flyttar samtidigt tappar ingenting', async () => {
  const andra = new Client({ connectionString: `postgresql://postgres@127.0.0.1:${db.port}/${db.database}` })
  await andra.connect()
  try {
    await Promise.all([
      flytta(db, EVA, m({ saved: [A], notes: { [A]: 'Ett' } })),
      flytta(andra, EVA, m({ saved: [B], notes: { [A]: 'Två' } })),
    ])
  } finally {
    await andra.end()
  }
  const { saved, notes } = await spara(db, EVA, [])
  assert.deepEqual(saved.sort(), [A, B].sort())
  assert.match(notes[A]!, /Ett/)
  assert.match(notes[A]!, /Två/)
})

test('profilen skriver aldrig över rollen', async () => {
  await spara(db, EVA, [{ t: 'profil', prof: PROF }])
  await db.query("update profiles set roll = 'agent' where id = $1", [EVA])
  await spara(db, EVA, [{ t: 'profil', prof: null }])
  assert.deepEqual((await db.query('select namn, onskemal, roll from profiles')).rows, [{ namn: null, onskemal: {}, roll: 'agent' }])
})

test('filen med egna uppgifter innehåller allt om den som laddar ner, och inget om andra', async () => {
  await spara(db, EVA, andringar(TOMT_MINNE, m({ saved: [A], notes: { [A]: 'Min' }, liked: [A], nope: [B], prof: PROF, searches: [{ ...TOMT, r: '3' }] })))
  await spara(db, ALI, [{ t: 'anteckning', hem: A, text: 'Alis hemlighet' }])
  for (const [vem, epost] of [[EVA, 'eva@example.test'], [ALI, 'ali@example.test']]) {
    await db.query(
      `insert into leads (id, typ, user_id, namn, epost, meddelande, samtycke) values (gen_random_uuid(), 'fraga', $1, 'N', $2, 'Hej från ' || $2, now())`,
      [vem, epost],
    )
  }
  const u = await uppgifter(db, EVA)
  assert.equal(u.namn, 'Eva')
  assert.deepEqual(u.onskemal, { rmin: '3', max: '', area: 'Täby Park', when: '', feats: ['Balkong'] })
  assert.equal(u.sparadeHem[0].anteckning, 'Min')
  assert.deepEqual(u.svep.map((s: { gillar: boolean }) => s.gillar), [true, false])
  assert.equal(u.sparadeSokningar.length, 1)
  assert.deepEqual(u.meddelandenTillMarkus.map((l: { meddelande: string }) => l.meddelande), ['Hej från eva@example.test'])
  assert.ok(!/ali|hemlighet/i.test(JSON.stringify(u)))
})

test('ett raderat konto lämnar inget kvar och stör ingen annan', async () => {
  await spara(db, EVA, [{ t: 'sparat', hem: A, pa: true }])
  await spara(db, ALI, [{ t: 'sparat', hem: A, pa: true }])
  await raderaKonto(db, EVA)
  assert.equal((await db.query('select * from auth.users where id = $1', [EVA])).rowCount, 0)
  assert.deepEqual((await spara(db, ALI, [])).saved, [A])
  await assert.rejects(spara(db, EVA, []), { code: '23503', constraint: 'profiles_id_fkey' }, 'sidan känner igen felet och loggar ut')
})
