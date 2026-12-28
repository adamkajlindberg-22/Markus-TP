import { test } from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { avtryck, narmast } from '../../lib/skarpa.ts'

/** En påhittad bild med några färgfält, så att två olika bilder går att skilja åt. */
const rita = (falt: string[], bredd = 3000, hojd = 2000) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${bredd}" height="${hojd}"><rect width="100%" height="100%" fill="#fff"/>${falt
    .map((f, i) => `<rect x="${(i * bredd) / falt.length}" y="${i % 2 ? hojd / 3 : 0}" width="${bredd / falt.length}" height="${hojd * 0.6}" fill="${f}"/>`)
    .join('')}</svg>`))
const KOK = ['#884422', '#ddccaa', '#224466', '#eeeeee']
const SOVRUM = ['#334455', '#99aabb', '#ffeecc', '#111111']
const stor = (falt: string[]) => rita(falt).jpeg({ quality: 90 }).toBuffer()
/** Som bilderna från prototypen: beskurna, små och hårt komprimerade. */
const liten = async (falt: string[]) => sharp(await stor(falt)).resize(723, 478).webp({ quality: 50 }).toBuffer()
const kandidater = async (...alla: string[][]) =>
  Promise.all(alla.map(async (f, i) => ({ id: String(i), avtryck: await avtryck(await stor(f), 'foto') })))

test('den lilla bilden hittar sitt original även när den är beskuren och komprimerad', async () => {
  const k = await kandidater(SOVRUM, KOK)
  assert.equal(narmast(await avtryck(await liten(KOK), 'foto'), k, 'foto'), '1')
  assert.equal(narmast(await avtryck(await liten(SOVRUM), 'foto'), k, 'foto'), '0')
})

test('samma hus i en annan färg förväxlas inte', async () => {
  const [rott, gult] = [['#8c1c1c', '#cc9966', '#8c1c1c'], ['#d8b84a', '#cc9966', '#d8b84a']]
  assert.equal(narmast(await avtryck(await liten(gult), 'foto'), await kandidater(rott, gult), 'foto'), '1')
})

test('finns inte originalet blir det inget byte', async () => {
  assert.equal(narmast(await avtryck(await liten(KOK), 'foto'), await kandidater(SOVRUM), 'foto'), null)
  assert.equal(narmast(await avtryck(await liten(KOK), 'foto'), [], 'foto'), null)
})

test('saknas originalet väljs inte originalet till ett liknande hus', async () => {
  const [gult, gratt] = [['#c9b070', '#cc9966', '#c9b070'], ['#b8a890', '#cc9966', '#b8a890']]
  const [lillaGula, lillaGraa] = [await avtryck(await liten(gult), 'foto'), await avtryck(await liten(gratt), 'foto')]
  const barraGratt = await kandidater(gratt)
  assert.equal(narmast(lillaGula, barraGratt, 'foto'), '0', 'så lika är de')
  assert.equal(narmast(lillaGula, barraGratt, 'foto', [lillaGraa]), null)
  assert.equal(narmast(lillaGraa, barraGratt, 'foto', [lillaGula]), '0')
})

test('en planritning jämförs utan sin vita ram, men en som ser annorlunda ut byts inte', async () => {
  const ritning = (kant: number, extra = '') =>
    sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${800 + 2 * kant}" height="${1000 + 2 * kant}"><rect width="100%" height="100%" fill="#fff"/>
      <g transform="translate(${kant} ${kant})"><path d="M10 10H790V990H10zM400 10V500H10M790 700H300V990" fill="none" stroke="#000" stroke-width="24"/>${extra}</g></svg>`))
      .png()
      .toBuffer()
  const utanRam = await avtryck(await ritning(0), 'planritning')
  assert.equal(narmast(utanRam, [{ id: 'ram', avtryck: await avtryck(await ritning(200), 'planritning') }], 'planritning'), 'ram')
  const annan = await avtryck(await ritning(200, '<rect x="350" y="500" width="430" height="190" fill="#777"/>'), 'planritning')
  assert.equal(narmast(utanRam, [{ id: 'annan', avtryck: annan }], 'planritning'), null)
})
