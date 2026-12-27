import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { Client } from 'pg'
import {
  adminAnmalningar, adminHem, adminLista, arAgent, foljKallan, laggTillBild, laggTillHem, ordnaBilder, publicera, raderaAnmalan,
  raderaBild, raderaHem, sparaBild, sparaHem, sparaVisning, svaraOmSaknat, sattAnmalningsstatus, taBortVisning,
} from '../../lib/maklare-sql.ts'
import { tillFormular } from '../../lib/maklare.ts'
import { importera, lasDatafiler } from '../../scripts/databas.ts'
import { lasHem } from '../../lib/hem-sql.ts'
import { fyllMedHem, tillfalligDatabas } from './stod.ts'

const EVA = '00000000-0000-4000-8000-00000000000a'
const MARKUS = '00000000-0000-4000-8000-00000000000c'
const NYTT = { titel: 'Testgatan 1', omrade: 'Täby Park', boendeform: 'Bostadsrätt', status: 'snart' as const }

let db: Client
let stang: () => Promise<void>
let hem: string

const oppna = async (slug: string) => (await lasHem(db)).find((h) => h.slug === slug)
const bild = { typ: 'foto' as const, fil: '/bilder/egna/a.webp', rum: 'Kök', alt: 'Kök', bredd: 10, hojd: 10 }

before(async () => {
  ;({ db, stang } = await tillfalligDatabas('arbete'))
})
after(() => stang?.())
beforeEach(async () => {
  await db.query('truncate listings, buildings, leads, viewings, hamtningar cascade; delete from auth.users')
  await fyllMedHem(db)
  hem = (await db.query("select id from listings where slug = 'boulevarden-51'")).rows[0].id
  for (const [id, roll] of [[EVA, 'besokare'], [MARKUS, 'agent']]) {
    await db.query('insert into auth.users values ($1, $2, now())', [id, `${roll}@example.test`])
    await db.query('insert into profiles (id, roll) values ($1, $2)', [id, roll])
  }
})

test('bara mäklaren räknas som mäklare', async () => {
  assert.deepEqual([await arAgent(db, MARKUS), await arAgent(db, EVA), await arAgent(db, randomUUID())], [true, false, false])
})

test('ett nytt hem är ett utkast tills det publiceras, och hamnar då först', async () => {
  const id = await laggTillHem(db, MARKUS, NYTT)
  const h = (await adminHem(db, MARKUS, id))!
  assert.deepEqual([h.slug, h.syns, h.annonslank, h.franMaklarringen, h.gatuadress], ['testgatan-1', false, null, false, 'Testgatan 1'])
  assert.equal(await oppna('testgatan-1'), undefined)
  await publicera(db, MARKUS, id, true)
  assert.equal((await lasHem(db))[0]!.slug, 'testgatan-1')
  await publicera(db, MARKUS, id, false)
  assert.equal(await oppna('testgatan-1'), undefined)
})

test('två hem med samma adress får olika sidor', async () => {
  const slug = async () => (await adminHem(db, MARKUS, await laggTillHem(db, MARKUS, { ...NYTT, titel: 'Boulevarden 51' })))!.slug
  assert.deepEqual([await slug(), await slug()], ['boulevarden-51-2', 'boulevarden-51-3'])
})

test('den som inte är mäklare kan inte ändra något, ens genom samma kod', async () => {
  await assert.rejects(laggTillHem(db, EVA, NYTT), /row-level security/)
  assert.equal(await sparaHem(db, EVA, hem, { pris: 1_000_000 }), false)
  assert.equal(await publicera(db, EVA, hem, false), false)
  assert.equal(await svaraOmSaknat(db, EVA, hem, 'sald'), false)
  assert.equal((await adminAnmalningar(db, EVA)).anmalningar.length, 0)
  await assert.rejects(laggTillBild(db, EVA, hem, bild), /row-level security/)
  await assert.rejects(sparaVisning(db, EVA, hem, { dag: '2030-01-14', fran: '17:00', till: '17:30', platser: null }), /row-level security/)
  assert.ok((await oppna('boulevarden-51'))!.pris !== 1_000_000)
})

test('det mäklaren ändrar syns och rörs inte av nästa import', async () => {
  assert.equal(await sparaHem(db, MARKUS, hem, { pris: 5_000_000, egenskaper: ['Hiss', 'Balkong'], hus: null, titel: 'Boulevarden 53' }), true)
  await importera(db, await lasDatafiler())
  const h = (await oppna('boulevarden-51'))!
  assert.deepEqual([h.pris, h.egenskaper, h.hus, h.titel, h.gatuadress], [5_000_000, ['Hiss', 'Balkong'], null, 'Boulevarden 53', 'Boulevarden 53'])
  assert.deepEqual((await adminHem(db, MARKUS, hem))!.egna, ['egenskaper', 'hus', 'pris', 'titel'])
})

test('ett fält som har ändrats på en annan enhet skrivs inte över utan att mäklaren har sett det', async () => {
  const fran = tillFormular((await adminHem(db, MARKUS, hem))!)
  const spara = (rubrik: string, da: string) => sparaHem(db, MARKUS, hem, { rubrik }, { rubrik: da })
  assert.equal(await spara('Från datorn', fran.rubrik), true)
  assert.equal(await spara('Från telefonen', fran.rubrik), 'krock')
  assert.equal((await adminHem(db, MARKUS, hem))!.rubrik, 'Från datorn')
  assert.equal(await sparaHem(db, MARKUS, hem, { pris: 1_234_000 }, { pris: fran.pris }), true, 'andra fält krockar inte')
  assert.equal(await spara('Från telefonen', 'Från datorn'), true)
})

test('mäklaren kan låta Mäklarringen styra ett fält igen', async () => {
  const fore = (await oppna('boulevarden-51'))!.avgift
  await sparaHem(db, MARKUS, hem, { avgift: 1, pris: 5_000_000 })
  await foljKallan(db, MARKUS, hem, 'avgift')
  await importera(db, await lasDatafiler())
  const h = (await oppna('boulevarden-51'))!
  assert.deepEqual([h.avgift, h.pris], [fore, 5_000_000])
})

test('bilder läggs sist, kan byta plats och raderas', async () => {
  const id = await laggTillBild(db, MARKUS, hem, bild)
  let b = (await adminHem(db, MARKUS, hem))!.bilder
  const foton = b.filter((x) => x.typ === 'foto').map((x) => x.id)
  assert.deepEqual([foton.length, foton.at(-1)], [5, id])
  await ordnaBilder(db, MARKUS, hem, [...foton].reverse())
  assert.equal((await oppna('boulevarden-51'))!.foton[0]!.alt, 'Kök')
  await sparaBild(db, MARKUS, id, { rum: 'Kök', egen: '' })
  assert.match((await adminHem(db, MARKUS, hem))!.bilder.find((x) => x.id === id)!.alt, /^Kök, Boulevarden/)
  await sparaBild(db, MARKUS, id, { rum: 'Planritning', egen: 'Hela våningen' })
  b = (await adminHem(db, MARKUS, hem))!.bilder
  assert.equal(b.find((x) => x.id === id)!.alt, 'Hela våningen')
  assert.deepEqual(b.filter((x) => x.typ === 'planritning').map((x) => x.id), [id])
  assert.equal(await raderaBild(db, MARKUS, id), '/bilder/egna/a.webp')
  await importera(db, await lasDatafiler())
  assert.equal((await oppna('boulevarden-51'))!.foton.length, 4, 'importen lämnar bilderna i fred')
})

test('rum och egen beskrivning ändras var för sig, så att en gammal sida inte raderar det andra', async () => {
  const id = await laggTillBild(db, MARKUS, hem, { ...bild, rum: null, alt: '' })
  const nu = async () => {
    const b = (await adminHem(db, MARKUS, hem))!.bilder.find((x) => x.id === id)!
    return [b.rum, b.alt]
  }
  await sparaBild(db, MARKUS, id, { rum: 'Kök' })
  assert.deepEqual(await nu(), ['Kök', 'Kök, Boulevarden 51'])
  await sparaBild(db, MARKUS, id, { egen: 'Kök med köksö' })
  assert.deepEqual(await nu(), ['Kök', 'Kök med köksö'])
  await sparaBild(db, MARKUS, id, { rum: 'Vardagsrum' })
  assert.deepEqual(await nu(), ['Vardagsrum', 'Kök med köksö'])
  await sparaBild(db, MARKUS, id, { egen: '' })
  assert.deepEqual(await nu(), ['Vardagsrum', 'Vardagsrum, Boulevarden 51'])
})

test('en ordning som inte stämmer med hemmets bilder ändrar ingenting', async () => {
  const foton = (await adminHem(db, MARKUS, hem))!.bilder.filter((x) => x.typ === 'foto').map((x) => x.id)
  for (const fel of [foton.slice(1), [...foton, randomUUID()], [foton[0]!, foton[0]!, foton[1]!]]) {
    assert.equal(await ordnaBilder(db, MARKUS, hem, fel), false)
  }
  assert.deepEqual((await adminHem(db, MARKUS, hem))!.bilder.filter((x) => x.typ === 'foto').map((x) => x.id), foton)
})

test('visningar sparas i svensk tid, visas för besökare och försvinner när de är slut', async () => {
  const id = await sparaVisning(db, MARKUS, hem, { dag: '2030-07-14', fran: '17:00', till: '17:30', platser: 2 })
  assert.deepEqual((await oppna('boulevarden-51'))!.visningar, [{ id, start: '2030-07-14T15:00:00.000Z', slut: '2030-07-14T15:30:00.000Z', fullbokad: false }])
  assert.equal(await sparaVisning(db, MARKUS, hem, { dag: '2030-07-14', fran: '17:00', till: '18:00', platser: null }), null, 'samma tid två gånger')
  assert.equal(await sparaVisning(db, MARKUS, hem, { dag: '2030-01-14', fran: '12:00', till: '12:30', platser: 3 }, id!), id)
  assert.equal((await oppna('boulevarden-51'))!.visningar[0]!.start, '2030-01-14T11:00:00.000Z')
  await db.query("update viewings set start = now() - interval '2 hours', slut = now() - interval '1 hour'")
  assert.deepEqual((await oppna('boulevarden-51'))!.visningar, [])
  assert.equal((await adminHem(db, MARKUS, hem))!.visningar.length, 1)
  assert.equal(await taBortVisning(db, MARKUS, id!), true)
})

test('inkorgen visar det senaste först, och status och radering fungerar', async () => {
  for (const [i, namn] of ['Första', 'Andra'].entries()) {
    await db.query(
      `insert into leads (id, typ, listing_id, namn, epost, meddelande, samtycke, skapad) values (gen_random_uuid(), 'visning', $1, $2, 'x@x.se', 'Hej', now(), now() + $3 * interval '1 minute')`,
      [hem, namn, i],
    )
  }
  const { anmalningar: lista } = await adminAnmalningar(db, MARKUS)
  assert.deepEqual(lista.map((a) => [a.namn, a.status, a.hem]), [['Andra', 'ny', 'Boulevarden 51'], ['Första', 'ny', 'Boulevarden 51']])
  assert.equal(await sattAnmalningsstatus(db, MARKUS, lista[0]!.id, 'klar'), true)
  assert.equal((await adminLista(db, MARKUS)).nyaAnmalningar, 1)
  assert.deepEqual((await adminAnmalningar(db, MARKUS)).antal, { ny: 1, kontaktad: 0, klar: 1 })
  assert.equal(await raderaAnmalan(db, EVA, lista[0]!.id), false)
  assert.equal(await raderaAnmalan(db, MARKUS, lista[0]!.id), true)
  assert.equal((await adminAnmalningar(db, MARKUS)).anmalningar.length, 1)
})

test('bara egna hem som inte syns går att radera, och bildernas filer lämnas tillbaka', async () => {
  assert.equal(await raderaHem(db, MARKUS, hem), null)
  const id = await laggTillHem(db, MARKUS, NYTT)
  await laggTillBild(db, MARKUS, id, bild)
  assert.deepEqual(await raderaHem(db, MARKUS, id), ['/bilder/egna/a.webp'])
  const sparat = await laggTillHem(db, MARKUS, NYTT)
  await db.query('insert into saved_listings (user_id, listing_id, sparad) values ($1, $2, now())', [EVA, sparat])
  assert.equal(await raderaHem(db, MARKUS, sparat), null, 'någon har sparat hemmet')
  assert.ok(await adminHem(db, MARKUS, sparat))
})

test('ett hem som saknas hos Mäklarringen ligger kvar tills mäklaren svarar', async () => {
  const fraga = async () => (await adminLista(db, MARKUS)).hem.find((h) => h.id === hem)!.saknas
  await db.query('update listings set saknas_sedan = now() where id = $1', [hem])
  assert.equal(await fraga(), true)
  await svaraOmSaknat(db, MARKUS, hem, 'behall')
  assert.equal(await fraga(), false)
  assert.ok(await oppna('boulevarden-51'))
  await db.query('update listings set saknas_besvarad = null where id = $1', [hem])
  await svaraOmSaknat(db, MARKUS, hem, 'sald')
  assert.equal((await oppna('boulevarden-51'))!.status, 'sald')
  await svaraOmSaknat(db, MARKUS, hem, 'dolj')
  assert.equal(await oppna('boulevarden-51'), undefined)
})
