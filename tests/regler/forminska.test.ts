import { test } from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { forminska } from '../../lib/forminska.ts'

const foto = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: '#bfd4e6' } })

test('platsen och kameran försvinner ur bilden, och den blir lagom stor och rättvänd', async () => {
  const original = await foto(4000, 3000)
    .jpeg()
    .withExif({ IFD0: { Make: 'Telefon', Orientation: '6' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '59/1 26/1 0/1' } })
    .withMetadata({ orientation: 6 })
    .toBuffer()
  assert.ok((await sharp(original).metadata()).exif, 'testbilden ska ha uppgifter att ta bort')
  const b = (await forminska(original))!
  const m = await sharp(b.data).metadata()
  assert.deepEqual([m.format, m.exif, m.width, m.height], ['webp', undefined, 1500, 2000])
  assert.deepEqual([b.bredd, b.hojd], [1500, 2000])
})

test('en liten bild förstoras inte, och något annat än en bild nekas', async () => {
  const b = (await forminska(await foto(300, 200).png().toBuffer()))!
  assert.deepEqual([b.bredd, b.hojd], [300, 200])
  assert.equal(await forminska(Buffer.from('<svg')), null)
  assert.equal(await forminska(Buffer.from('hej')), null)
})
