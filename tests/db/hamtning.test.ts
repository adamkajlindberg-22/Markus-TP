import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Client } from 'pg'
import { Hamtfel, type Kallhem } from '../../lib/hamtning.ts'
import { arDagsAttHamta, korHamtning, type Kalla } from '../../lib/hamtning-sql.ts'
import { adminHem, adminLista, foljKallan, publicera, sparaHem, svaraOmSaknat } from '../../lib/maklare-sql.ts'
import { lasHem } from '../../lib/hem-sql.ts'
import { fyllMedHem, nyKoppling, tillfalligDatabas } from './stod.ts'

const MARKUS = '00000000-0000-4000-8000-00000000000c'
let db: Client
let stang: () => Promise<void>
let uppladdade: string[]
let varningar: string[]

before(async () => {
  ;({ db, stang } = await tillfalligDatabas('hamtning'))
  await db.query("insert into auth.users (id, email, email_confirmed_at) values ($1, 'm@example.test', now())", [MARKUS])
  await db.query("insert into profiles (id, roll) values ($1, 'agent')", [MARKUS])
})
after(() => stang())
beforeEach(async () => {
  await db.query('truncate listings, buildings, hamtningar cascade')
  await fyllMedHem(db)
  uppladdade = []
  varningar = []
})

const med = <T>(arbete: (k: Client) => Promise<T>) => arbete(db)
/** Alla hem som de ser ut hos källan när inget har ändrats. */
const somNu = async (): Promise<Kallhem[]> =>
  (await db.query('select kall_id, annonslank, titel, status, pris from listings where kall_id is not null order by ordning')).rows.map((r) => ({
    kallId: r.kall_id,
    lank: r.annonslank,
    falt: { titel: r.titel, status: r.status, rubrik: 'Rubrik hos källan', ...(r.pris && { pris: r.pris }) },
    bilder: [{ url: `https://bild.test/${r.kall_id}.jpg`, typ: 'foto' }],
  }))
const NYTT: Kallhem = {
  kallId: 'objnytt', lank: 'https://www.maklarringen.se/maklare/nytt-objnytt',
  falt: { titel: 'Nygatan 1', omrade: 'Täby Park', boendeform: 'Bostadsrätt', status: 'snart', pris: 4_100_000, rum: 3, beskrivning: ['Ett.', 'Två.'] },
  bilder: [{ url: 'https://bild.test/1.jpg', typ: 'foto' }, { url: 'https://bild.test/trasig.jpg', typ: 'foto' }, { url: 'https://bild.test/plan.jpg', typ: 'planritning' }],
}
const kor = (hem: Kallhem[] | (() => Promise<Kallhem[]>), mer: Partial<Kalla> = {}) =>
  korHamtning(med, {
    hamta: typeof hem === 'function' ? hem : async () => hem,
    spara: async (id, url) => {
      if (url.includes('trasig')) return null
      const fil = `/bilder/egna/${id}/${uppladdade.length}.webp`
      uppladdade.push(fil)
      return { fil, bredd: 800, hojd: 600 }
    },
    taBort: async (filer) => void (uppladdade = uppladdade.filter((f) => !filer.includes(f))),
    varna: async (text) => void varningar.push(text),
    ...mer,
  })
const allt = async () =>
  JSON.stringify([
    (await db.query('select * from listings order by id')).rows,
    (await db.query('select * from listing_images order by id')).rows,
    (await db.query('select * from listing_features order by listing_id, egenskap')).rows,
  ])
const idFor = async (kall: string) => (await db.query('select id from listings where kall_id = $1', [kall])).rows[0].id as string

test('ett nytt hem blir ett utkast som bara mäklaren ser', async () => {
  const fore = await lasHem(db)
  const hem = [...(await somNu()), NYTT]
  assert.deepEqual(await kor(hem), { nya: 1, andrade: 0, saknade: 0 })
  assert.deepEqual((await lasHem(db)).map((h) => h.slug), fore.map((h) => h.slug))
  const h = (await adminHem(db, MARKUS, await idFor('objnytt')))!
  assert.deepEqual([h.titel, h.slug, h.syns, h.pris, h.rum, h.annonslank], ['Nygatan 1', 'nygatan-1', false, 4_100_000, 3, NYTT.lank])
  assert.deepEqual(h.beskrivning, ['Ett.', 'Två.'])
  assert.deepEqual(h.egna, [])
  // Den trasiga bilden hoppas över och provas igen nästa gång. Planritningen behöver ingen text, det gör fotot.
  assert.deepEqual(h.bilder.map((b) => [b.typ, b.alt]), [['foto', ''], ['planritning', 'Planritning, Nygatan 1']])
  assert.deepEqual(await kor(hem, { spara: async (id) => ({ fil: `/bilder/egna/${id}/igen.webp`, bredd: 8, hojd: 6 }) }), { nya: 0, andrade: 1, saknade: 0 })
  assert.equal((await adminHem(db, MARKUS, h.id))!.bilder.length, 3)
  assert.deepEqual(await kor(hem), { nya: 0, andrade: 0, saknade: 0 })
})

test('ett ändrat pris följer med, men mäklarens egna ändringar och sidans texter ligger kvar', async () => {
  const hem = await somNu()
  const [a, b] = hem.filter((h) => h.falt.pris) as [Kallhem, Kallhem]
  const [ida, idb] = [await idFor(a.kallId), await idFor(b.kallId)]
  const rubrik = (await adminHem(db, MARKUS, ida))!.rubrik
  await sparaHem(db, MARKUS, idb, { pris: 9_000_000 })
  a.falt.pris = 1_234_000
  b.falt.pris = 2_345_000
  assert.deepEqual(await kor(hem), { nya: 0, andrade: 1, saknade: 0 })
  assert.deepEqual([(await adminHem(db, MARKUS, ida))!.pris, (await adminHem(db, MARKUS, idb))!.pris], [1_234_000, 9_000_000])
  assert.equal((await adminHem(db, MARKUS, ida))!.rubrik, rubrik, 'sidans rubrik ligger kvar första gången')

  a.falt.rubrik = 'Nyskriven rubrik'
  await kor(hem)
  assert.equal((await adminHem(db, MARKUS, ida))!.rubrik, 'Nyskriven rubrik', 'en senare ändring hos källan följer med')

  assert.equal(await foljKallan(db, MARKUS, idb, 'pris'), true)
  const efter = (await adminHem(db, MARKUS, idb))!
  assert.deepEqual([efter.pris, efter.egna], [2_345_000, []], 'källans uppgift kommer tillbaka direkt')
})

test('ett hem som saknas ligger kvar tills mäklaren svarar, och frågan försvinner om det kommer tillbaka', async () => {
  const hem = await somNu()
  const borta = hem[4]!
  const id = await idFor(borta.kallId)
  const fraga = async () => (await adminLista(db, MARKUS)).hem.filter((h) => h.saknas).map((h) => h.id)
  assert.deepEqual(await kor(hem.filter((h) => h !== borta)), { nya: 0, andrade: 0, saknade: 1 })
  assert.equal((await lasHem(db)).length, 19)
  assert.deepEqual(await fraga(), [id])
  await kor(hem)
  assert.deepEqual(await fraga(), [])
  await kor(hem.filter((h) => h !== borta))
  await svaraOmSaknat(db, MARKUS, id, 'behall')
  await kor(hem.filter((h) => h !== borta))
  assert.deepEqual(await fraga(), [], 'mäklaren får inte samma fråga igen')
  await publicera(db, MARKUS, id, false)
  assert.equal((await lasHem(db)).length, 18)
})

test('en trasig, tom, halv eller avbruten hämtning ändrar ingenting, och mäklaren varnas en gång', async () => {
  const hem = await somNu()
  await kor(hem)
  const fore = await allt()
  const dyrare = hem.map((h) => ({ ...h, falt: { ...h.falt, pris: 7_000_000 } }))
  const fel: [string, RegExp, Parameters<typeof kor>[0], Partial<Kalla>?][] = [
    ['tom', /inga hem/, []],
    ['halv', /bara 5 av 19/, dyrare.slice(0, 5)],
    ['trasig', /pris/, [...dyrare.slice(1), { ...dyrare[0]!, falt: { ...dyrare[0]!.falt, pris: 12 } }]],
    ['nere', /svarade inte/, async () => Promise.reject(new Hamtfel('Mäklarringens sida svarade inte.'))],
    ['oväntat', /oväntat/, async () => Promise.reject(new TypeError('x is undefined'))],
    ['bildlagringen nere', /oväntat/, [...dyrare, NYTT], { spara: async () => Promise.reject(new Error('nere')) }],
  ]
  for (const [namn, text, svar, mer] of fel) {
    const r = await kor(svar, mer)
    assert.ok(typeof r === 'object' && 'fel' in r, namn)
    assert.match(r.fel, text, namn)
    assert.equal(await allt(), fore, namn)
  }
  assert.equal(varningar.length, 1)
  assert.match(varningar[0]!, /inga hem/)
  const { hamtning, senastLyckad } = await adminLista(db, MARKUS)
  assert.deepEqual([hamtning!.klar, /oväntat/.test(hamtning!.fel!), typeof senastLyckad], [true, true, 'string'])
  await kor(hem)
  assert.equal((await adminLista(db, MARKUS)).hamtning!.fel, null)
  await kor([])
  assert.equal(varningar.length, 2, 'ett nytt fel efter en lyckad hämtning ger en ny varning')
})

test('går databasen sönder mitt i skrivningen rullas allt tillbaka och uppladdade bilder tas bort', async () => {
  const hem = await somNu()
  const fore = await allt()
  // Priset passerar reglerna men databasen säger nej.
  await db.query("alter table listings add constraint prov check (titel <> 'Nygatan 1')")
  const r = await kor([...hem.map((h) => ({ ...h, falt: { ...h.falt, pris: 7_000_000 } })), NYTT])
  await db.query('alter table listings drop constraint prov')
  assert.ok(typeof r === 'object' && 'fel' in r)
  assert.equal(await allt(), fore)
  assert.deepEqual(uppladdade, [])
})

test('går varningen inte att mejla provas den igen vid nästa fel', async () => {
  await kor([], { varna: async () => Promise.reject(new Error('mejlet nere')) })
  await kor([])
  assert.equal(varningar.length, 1)
})

test('bara en hämtning i taget, men en som har fastnat blockerar inte', async () => {
  const andra = await nyKoppling(db)
  const hem = await somNu()
  let slapp!: () => void
  const forsta = kor(async () => {
    await new Promise<void>((r) => (slapp = r))
    return hem
  })
  while (!slapp) await new Promise((r) => setTimeout(r, 5))
  const svar = await korHamtning((arbete) => arbete(andra), { hamta: async () => hem, spara: async () => null, taBort: async () => {}, varna: async () => {} })
  assert.equal(svar, 'pagar')
  slapp()
  assert.deepEqual(await forsta, { nya: 0, andrade: 0, saknade: 0 })
  await db.query("insert into hamtningar (start) values (now() - interval '1 hour')")
  assert.ok(typeof (await kor(hem)) === 'object')
  await andra.end()
})

test('nästa hämtning görs efter sex timmar, eller efter en timme om den förra misslyckades', async () => {
  assert.equal(await arDagsAttHamta(db), true)
  const satt = (alder: string, fel: string | null) =>
    db.query('truncate hamtningar').then(() => db.query('insert into hamtningar (start, slut, fel) values (now() - $1::interval, now() - $1::interval, $2)', [alder, fel]))
  for (const [alder, fel, vantat] of [['5 hours', null, false], ['7 hours', null, true], ['30 minutes', 'x', false], ['2 hours', 'x', true]] as const) {
    await satt(alder, fel)
    assert.equal(await arDagsAttHamta(db), vantat, `${alder} ${fel}`)
  }
})
