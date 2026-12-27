import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Client } from 'pg'
import { Hamtfel, type Kallhem } from '../../lib/hamtning.ts'
import { arDagsAttHamta, korHamtning, stangAvbrutna, type Kalla } from '../../lib/hamtning-sql.ts'
import { adminHem, adminLista, foljKallan, publicera, sparaBild, sparaHem, sparaVisning, svaraOmSaknat, taBortVisning } from '../../lib/maklare-sql.ts'
import { svenskTid } from '../../lib/tid.ts'
import { sparaAnmalan } from '../../lib/anmalan-sql.ts'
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
    bilder: [{ id: r.kall_id, url: `https://bild.test/${r.kall_id}.jpg`, typ: 'foto' }],
    visningar: [],
  }))
const NYTT: Kallhem = {
  kallId: 'objnytt', lank: 'https://www.maklarringen.se/maklare/nytt-objnytt',
  falt: { titel: 'Nygatan 1', omrade: 'Täby Park', boendeform: 'Bostadsrätt', status: 'snart', pris: 4_100_000, rum: 3, beskrivning: ['Ett.', 'Två.'] },
  bilder: [
    { id: '1', url: 'https://bild.test/1.jpg', typ: 'foto' }, { id: 'trasig', url: 'https://bild.test/trasig.jpg', typ: 'foto' },
    { id: 'plan', url: 'https://bild.test/plan.jpg', typ: 'planritning' },
  ],
  visningar: [],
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
    (await db.query('select * from viewings order by id')).rows,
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

test('visningar följer källan, men en visning som mäklaren har ändrat eller tagit bort rörs inte', async () => {
  const hem = await somNu()
  const h = hem[0]!
  const id = await idFor(h.kallId)
  const tider = async () => (await adminHem(db, MARKUS, id))!.visningar.filter((v) => !v.borta).map((v) => [svenskTid(v.start).dag, svenskTid(v.start).kl, svenskTid(v.slut).kl])
  const v = (nr: string, dag: string, fran = '12:00', till = '13:00') => ({ id: nr, start: `${dag}T${fran}`, slut: `${dag}T${till}` })
  await sparaVisning(db, MARKUS, id, { dag: '2099-01-05', fran: '12:00', till: '12:30', platser: 4 })
  h.visningar = [v('a', '2099-01-01'), v('b', '2099-07-02'), v('c', '2099-01-03'), v('krock', '2099-01-05')]
  assert.deepEqual(await kor(hem), { nya: 0, andrade: 1, saknade: 0 })
  assert.deepEqual(await tider(), [['2099-01-01', '12:00', '13:00'], ['2099-01-03', '12:00', '13:00'], ['2099-01-05', '12:00', '12:30'], ['2099-07-02', '12:00', '13:00']])
  assert.deepEqual(await kor(hem), { nya: 0, andrade: 0, saknade: 0 })

  // Markus flyttar a och tar bort c. Källan flyttar a och b, och ställer sedan in b.
  const nr = async (dag: string) => (await adminHem(db, MARKUS, id))!.visningar.find((x) => svenskTid(x.start).dag === dag)!.id
  await sparaVisning(db, MARKUS, id, { dag: '2099-01-01', fran: '15:00', till: '16:00', platser: null }, await nr('2099-01-01'))
  await taBortVisning(db, MARKUS, await nr('2099-01-03'))
  h.visningar = [v('a', '2099-01-01', '18:00', '19:00'), v('b', '2099-07-02', '17:00', '18:00'), v('c', '2099-01-03')]
  await kor(hem)
  assert.deepEqual(await tider(), [['2099-01-01', '15:00', '16:00'], ['2099-01-05', '12:00', '12:30'], ['2099-07-02', '17:00', '18:00']])
  h.visningar = []
  assert.deepEqual(await kor(hem), { nya: 0, andrade: 1, saknade: 0 })
  assert.deepEqual(await tider(), [['2099-01-01', '15:00', '16:00'], ['2099-01-05', '12:00', '12:30']])
})

test('ändrar mäklaren bara antalet platser fortsätter tiden att följa källan', async () => {
  const hem = await somNu()
  const h = hem[0]!
  const id = await idFor(h.kallId)
  h.visningar = [{ id: 'a', start: '2099-01-01T12:00', slut: '2099-01-01T13:00' }]
  await kor(hem)
  const forsta = (await adminHem(db, MARKUS, id))!.visningar[0]!
  await sparaVisning(db, MARKUS, id, { dag: '2099-01-01', fran: '12:00', till: '13:00', platser: 6 }, forsta.id)
  h.visningar = [{ id: 'a', start: '2099-01-02T12:00', slut: '2099-01-02T13:00' }]
  await kor(hem)
  const [efter] = (await adminHem(db, MARKUS, id))!.visningar
  assert.deepEqual([efter!.id, efter!.platser, svenskTid(efter!.start).dag], [forsta.id, 6, '2099-01-02'])
})

test('det mäklaren sparar medan bilderna kopieras skrivs inte över', async () => {
  const hem = await somNu()
  await kor(hem)
  const a = hem.find((h) => h.falt.pris)!
  const b = hem.find((h) => h.falt.status === 'snart' && h !== a)!
  const [ida, idb] = [await idFor(a.kallId), await idFor(b.kallId)]
  a.falt.pris = 2_222_000
  b.falt.status = 'salu'
  let sparat = false
  await kor([...hem, NYTT], {
    spara: async () => {
      if (!sparat) {
        sparat = true
        await sparaHem(db, MARKUS, ida, { pris: 9_999_000 })
        await sparaHem(db, MARKUS, idb, { status: 'sald' })
      }
      return null
    },
  })
  assert.deepEqual([(await adminHem(db, MARKUS, ida))!.pris, (await adminHem(db, MARKUS, idb))!.status], [9_999_000, 'sald'])
})

test('en visning som försvinner och kommer tillbaka behåller platser och bokningar', async () => {
  const hem = await somNu()
  const h = hem[0]!
  const id = await idFor(h.kallId)
  const { slug } = (await adminHem(db, MARKUS, id))!
  const a = { id: 'a', start: '2099-01-01T12:00', slut: '2099-01-01T13:00' }
  h.visningar = [a]
  await kor(hem)
  const forst = (await adminHem(db, MARKUS, id))!.visningar[0]!
  await sparaVisning(db, MARKUS, id, { dag: '2099-01-01', fran: '12:00', till: '13:00', platser: 1 }, forst.id)
  const anmalan = { id: crypto.randomUUID(), typ: 'visning' as const, hem: slug, namn: 'Eva', epost: 'eva@example.test', telefon: null, meddelande: 'Hej', visning: forst.id, rattar: [] }
  assert.equal(await sparaAnmalan(db, anmalan, null), 'sparad')

  h.visningar = []
  assert.deepEqual(await kor(hem), { nya: 0, andrade: 1, saknade: 0 })
  const oppna = async () => (await lasHem(db)).find((x) => x.slug === slug)!.visningar
  assert.deepEqual(await oppna(), [], 'besökaren ser den inte')
  assert.equal(await sparaAnmalan(db, { ...anmalan, id: crypto.randomUUID(), epost: 'bo@example.test' }, null), 'borta')
  const dold = (await adminHem(db, MARKUS, id))!.visningar[0]!
  assert.deepEqual([dold.id, dold.borta, dold.anmalda], [forst.id, true, 1], 'mäklaren ser den och vem som har bokat')
  assert.deepEqual(await kor(hem), { nya: 0, andrade: 0, saknade: 0 })

  h.visningar = [a]
  assert.deepEqual(await kor(hem), { nya: 0, andrade: 1, saknade: 0 })
  const igen = (await adminHem(db, MARKUS, id))!.visningar[0]!
  assert.deepEqual([igen.id, igen.borta, igen.platser, igen.anmalda], [forst.id, false, 1, 1])
  assert.equal((await oppna())[0]!.fullbokad, true)
})

test('visningar som byter tid med varandra blir rätt direkt', async () => {
  const hem = await somNu()
  const h = hem[0]!
  const id = await idFor(h.kallId)
  const v = (nr: string, fran: number, till: number) => ({ id: nr, start: `2099-01-01T${fran}:00`, slut: `2099-01-01T${till}:00` })
  const tider = async () => (await lasHem(db)).find((x) => x.annonslank === h.lank)!.visningar.map((x) => `${svenskTid(x.start).kl}-${svenskTid(x.slut).kl}`)
  h.visningar = [v('a', 10, 11), v('b', 11, 12)]
  await kor(hem)
  h.visningar = [v('a', 11, 12), v('b', 12, 13)]
  await kor(hem)
  assert.deepEqual(await tider(), ['11:00-12:00', '12:00-13:00'])
  h.visningar = [v('a', 12, 14), v('b', 11, 13)]
  await kor(hem)
  assert.deepEqual(await tider(), ['11:00-13:00', '12:00-14:00'])
  assert.equal((await adminHem(db, MARKUS, id))!.visningar.length, 2)
})

test('en visning som källan har gjort om tar över bokningarna på samma tid', async () => {
  const hem = await somNu()
  const h = hem[0]!
  const id = await idFor(h.kallId)
  const { slug } = (await adminHem(db, MARKUS, id))!
  const a = { id: 'a', start: '2099-01-01T12:00', slut: '2099-01-01T13:00' }
  h.visningar = [a]
  await kor(hem)
  const forst = (await adminHem(db, MARKUS, id))!.visningar[0]!
  await sparaAnmalan(db, { id: crypto.randomUUID(), typ: 'visning', hem: slug, namn: 'Eva', epost: 'eva@example.test', telefon: null, meddelande: 'Hej', visning: forst.id, rattar: [] }, null)
  h.visningar = [{ ...a, id: 'ny' }]
  await kor(hem)
  assert.deepEqual((await adminHem(db, MARKUS, id))!.visningar.map((v) => [v.id, v.anmalda, v.borta]), [[forst.id, 1, false]])
})

test('mäklarens egen visning går före källans när de börjar samtidigt', async () => {
  const hem = await somNu()
  const h = hem[0]!
  const id = await idFor(h.kallId)
  h.visningar = [{ id: 'a', start: '2099-01-01T10:00', slut: '2099-01-01T11:00' }]
  await kor(hem)
  const egen = await sparaVisning(db, MARKUS, id, { dag: '2099-01-01', fran: '12:00', till: '12:30', platser: 3 })
  h.visningar = [{ id: 'a', start: '2099-01-01T12:00', slut: '2099-01-01T13:00' }, { id: 'b', start: '2099-01-01T12:00', slut: '2099-01-01T13:00' }]
  await kor(hem)
  assert.deepEqual((await adminHem(db, MARKUS, id))!.visningar.map((v) => [v.id, v.platser]), [[egen, 3]])
  await taBortVisning(db, MARKUS, egen!)
  await kor(hem)
  assert.equal((await adminHem(db, MARKUS, id))!.visningar.length, 1, 'källans kommer tillbaka när den egna är borta')
})

test('en visning som mäklaren har tagit bort kommer inte tillbaka efter ett uppehåll hos källan', async () => {
  const hem = await somNu()
  const h = hem[0]!
  const id = await idFor(h.kallId)
  const a = { id: 'a', start: '2099-01-01T12:00', slut: '2099-01-01T13:00' }
  h.visningar = [a]
  await kor(hem)
  await taBortVisning(db, MARKUS, (await adminHem(db, MARKUS, id))!.visningar[0]!.id)
  for (const nu of [[], [a]]) {
    h.visningar = nu
    await kor(hem)
  }
  assert.deepEqual((await adminHem(db, MARKUS, id))!.visningar, [])
})

test('byter hemmet namn följer bildtexterna med, även på bilder som hämtas senare', async () => {
  await kor([...(await somNu()), { ...NYTT, bilder: [NYTT.bilder[0]!] }])
  const id = await idFor('objnytt')
  const bild = (await adminHem(db, MARKUS, id))!.bilder[0]!
  await sparaBild(db, MARKUS, bild.id, { rum: 'Kök' })
  await sparaHem(db, MARKUS, id, { titel: 'Parkvillan' })
  await kor([...(await somNu()).filter((h) => h.kallId !== 'objnytt'), { ...NYTT, bilder: [NYTT.bilder[0]!, NYTT.bilder[2]!] }])
  assert.deepEqual((await adminHem(db, MARKUS, id))!.bilder.map((b) => b.alt), ['Kök, Parkvillan', 'Planritning, Parkvillan'])
  await sparaBild(db, MARKUS, bild.id, { egen: 'Köket med ö' })
  await sparaHem(db, MARKUS, id, { titel: 'Nygatan 1' })
  assert.equal((await adminHem(db, MARKUS, id))!.bilder[0]!.alt, 'Köket med ö')
})

test('en hämtning som avbröts mitt i ger också ett mejl, men bara ett', async () => {
  await db.query("insert into hamtningar (start) values (now() - interval '11 minutes')")
  const varna = async (text: string) => void varningar.push(text)
  await stangAvbrutna(med, varna)
  await stangAvbrutna(med, varna)
  assert.deepEqual(varningar, ['Hämtningen avbröts.'])
  const { hamtning } = await adminLista(db, MARKUS)
  assert.deepEqual([hamtning!.klar, hamtning!.fel], [true, 'Hämtningen avbröts.'])
  await kor(await somNu())
  await db.query("insert into hamtningar (start) values (now() - interval '1 hour')")
  await db.query('insert into hamtningar default values')
  await stangAvbrutna(med, varna)
  assert.equal((await adminLista(db, MARKUS)).hamtning!.klar, false, 'en som pågår rörs inte')
  assert.equal(varningar.length, 2, 'efter en lyckad hämtning är nästa fel nytt')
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

test('bilderna behåller källans ordning, och går en fel städas även de som blev klara samtidigt', async () => {
  const bilder = Array.from({ length: 6 }, (_, i) => ({ id: `b${i}`, url: `https://bild.test/${i}`, typ: 'foto' as const }))
  const hem = [...(await somNu()), { ...NYTT, bilder }]
  // Senare bilder blir klara först.
  const spara = (trasig?: string) => async (id: string, url: string) => {
    const nr = Number(url.at(-1))
    await new Promise((r) => setTimeout(r, 40 - nr * 6))
    if (url === trasig) throw new Hamtfel('Bilderna hos Mäklarringen gick inte att läsa (500).')
    const fil = `/bilder/egna/${id}/${nr}.webp`
    uppladdade.push(fil)
    return { fil, bredd: 8, hojd: 6 }
  }
  const r = await kor(hem, { spara: spara('https://bild.test/5') })
  assert.ok(typeof r === 'object' && 'fel' in r)
  assert.deepEqual(uppladdade, [])
  await kor(hem, { spara: spara() })
  assert.deepEqual((await adminHem(db, MARKUS, await idFor('objnytt')))!.bilder.map((b) => b.fil.at(-6)), ['0', '1', '2', '3', '4', '5'])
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
