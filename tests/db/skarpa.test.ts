import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Client } from 'pg'
import sharp from 'sharp'
import type { Kallbild, Kallhem } from '../../lib/hamtning.ts'
import { bytTillSkarpa, type Skarpkalla } from '../../lib/skarpa-sql.ts'
import { fyllMedHem, tillfalligDatabas } from './stod.ts'

let db: Client
let stang: () => Promise<void>
let lagrade: string[]
const innehall = new Map<string, Buffer>()

before(async () => {
  ;({ db, stang } = await tillfalligDatabas('skarpa'))
})
after(() => stang())
beforeEach(async () => {
  await db.query('truncate listings, buildings cascade')
  await fyllMedHem(db)
  lagrade = []
})

const HEM = 'boulevarden-46'
/** Alla bilder i datafilen. De som inte byts räknas som kvar. */
const SMA = 78
const med = <T>(arbete: (k: Client) => Promise<T>) => arbete(db)
const bilderna = async (slug = HEM) =>
  (await db.query('select i.* from listing_images i join listings l on l.id = i.listing_id where l.slug = $1 order by typ, ordning', [slug])).rows
/** Källan har samma bilder som sidan, fast stora och i omvänd ordning. */
const lasLokal = async (fil: string) => innehall.get(fil) ?? sharp(`public${fil}`).toBuffer()
const kallan = async (slug = HEM): Promise<Kallhem> => {
  const { rows } = await db.query('select kall_id, annonslank, titel from listings where slug = $1', [slug])
  const bilder = (await bilderna(slug)).map((b): Kallbild => ({ id: b.id, url: b.fil, typ: b.typ })).reverse()
  return { kallId: rows[0].kall_id, lank: rows[0].annonslank, falt: { titel: rows[0].titel }, bilder, visningar: [] }
}
const kor = async (hem: Kallhem[], mer: Partial<Skarpkalla> = {}) =>
  bytTillSkarpa(med, {
    hamta: async () => hem,
    original: async (url) => sharp(`public${url}`).resize({ width: 2400 }).jpeg({ quality: 92 }).toBuffer(),
    las: lasLokal,
    spara: async (id, data) => {
      const fil = `/bilder/egna/${id}/${lagrade.length}.webp`
      lagrade.push(fil)
      innehall.set(fil, data)
      return fil
    },
    taBort: async (filer) => void (lagrade = lagrade.filter((f) => !filer.includes(f))),
    ...mer,
  })
const utanFil = (rader: any[]) => rader.map(({ fil: _, bredd: __, hojd: ___, ...r }) => r)

test('de små bilderna byts mot stora, men text, rum och ordning ligger kvar', async () => {
  await db.query("update listing_images set rum = 'Kök', alt_text = 'Köket mot gården' where fil = $1", [`/bilder/hem/${HEM}/2.webp`])
  const [fore, andra] = [await bilderna(), await bilderna('boulevarden-27')]
  assert.deepEqual(await kor([await kallan()]), { bytta: 4, kvar: SMA - 4 })
  const efter = await bilderna()
  assert.deepEqual(utanFil(efter), utanFil(fore))
  assert.ok(efter.every((b) => b.fil.startsWith('/bilder/egna/') && Math.max(b.bredd, b.hojd) === 2000), 'stora och i den egna lagringen')
  assert.equal(new Set(efter.map((b) => b.fil)).size, 4)
  assert.deepEqual(await bilderna('boulevarden-27'), andra, 'andra hem rörs inte')
  assert.deepEqual(await kor([await kallan()]), { bytta: 0, kvar: SMA - 4 }, 'en gång till gör ingenting')
  await fyllMedHem(db)
  assert.deepEqual(await bilderna(), efter, 'importen lägger inte tillbaka de små')
})

test('en planritning med utpekade foton byts inte, för då skulle punkterna hamna fel', async () => {
  await db.query('update listing_images set plan_x = 20, plan_y = 30 where fil = $1', [`/bilder/hem/${HEM}/1.webp`])
  assert.deepEqual(await kor([await kallan()]), { bytta: 3, kvar: SMA - 3 })
  const efter = await bilderna()
  assert.equal(efter.find((b) => b.typ === 'planritning').fil, `/bilder/hem/${HEM}/planritning.webp`)
  assert.equal(efter[0].plan_x, '20.0')
})

test('fotot av området byts inte mot AI-bilden som Mäklarringen visar för samma hem', async () => {
  const hem = await kallan('taby-park-hogst-upp')
  const kvallsbild = async () =>
    sharp({ create: { width: 1536, height: 1024, channels: 3, background: '#b4552a' } }).composite([{ input: Buffer.from('<svg width="1536" height="500"><rect width="1536" height="500" fill="#2a1a30"/></svg>'), left: 0, top: 524 }]).jpeg().toBuffer()
  assert.deepEqual(await kor([hem], { original: kvallsbild }), { bytta: 0, kvar: SMA })
  assert.deepEqual(lagrade, [])
})

test('en bild som inte finns hos källan, är trasig eller inte är större ligger kvar', async () => {
  const hem = await kallan()
  const fore = await bilderna()
  assert.deepEqual(await kor([{ ...hem, bilder: hem.bilder.slice(0, 1) }], { original: async () => null }), { bytta: 0, kvar: SMA })
  assert.deepEqual(await kor([hem], { original: lasLokal }), { bytta: 0, kvar: SMA })
  assert.deepEqual(await bilderna(), fore)
  assert.deepEqual(lagrade, [])
})

test('två lika kolonihus förväxlas inte när det enas original saknas, inte heller vid nästa körning', async () => {
  const hem = await kallan('toftesta-by-39')
  const gult = '/bilder/hem/toftesta-by-39/3.webp'
  const utanGult = [{ ...hem, bilder: hem.bilder.filter((b) => b.url !== gult) }]
  await kor(utanGult)
  const efter = await bilderna('toftesta-by-39')
  assert.equal(efter.filter((b) => b.fil.startsWith('/bilder/egna/')).length, efter.length - 1)
  assert.deepEqual(await kor(utanGult), { bytta: 0, kvar: SMA - efter.length + 1 })
  assert.ok((await bilderna('toftesta-by-39')).some((b) => b.fil === gult))
})

test('byter mäklaren bild under tiden gäller mäklarens, och går något fel städas det uppladdade bort', async () => {
  const hem = await kallan()
  const min = `/bilder/hem/${HEM}/1.webp`
  const svar = await kor([hem], {
    spara: async (id) => {
      await db.query("update listing_images set fil = '/bilder/egna/min.webp' where fil = $1", [min])
      const fil = `/bilder/egna/${id}/${lagrade.length}.webp`
      lagrade.push(fil)
      return fil
    },
  })
  assert.deepEqual(svar, { bytta: 3, kvar: SMA - 3 })
  assert.ok((await bilderna()).some((b) => b.fil === '/bilder/egna/min.webp'))
  assert.equal(lagrade.length, 3, 'den som inte användes är borttagen')

  const nasta = await kallan('boulevarden-27')
  lagrade = []
  let nr = 0
  await assert.rejects(
    kor([nasta], {
      spara: async () => {
        if (nr++) throw new Error('lagringen är full')
        lagrade.push('/bilder/egna/a.webp')
        return '/bilder/egna/a.webp'
      },
    }),
    /full/,
  )
  assert.deepEqual(lagrade, [], 'inget blir liggande')
  assert.ok((await bilderna('boulevarden-27')).every((b) => b.fil.startsWith('/bilder/hem/')))
})
