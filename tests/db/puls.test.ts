import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Client } from 'pg'
import { korAlla } from '../../lib/jobb-sql.ts'
import { slaPuls, slarPulsen } from '../../lib/puls-sql.ts'
import { farRapportera } from '../../lib/grans.ts'
import { tillfalligDatabas } from './stod.ts'

let db: Client
let stang: () => Promise<void>
before(async () => {
  ;({ db, stang } = await tillfalligDatabas('puls'))
})
after(() => stang())

test('pulsen visar om de schemalagda jobben fortfarande körs', async () => {
  assert.equal(await slarPulsen(db), false, 'de har aldrig körts')
  await slaPuls(db)
  await slaPuls(db)
  assert.equal(await slarPulsen(db), true)
  await db.query("update intern.puls set senast = now() - interval '21 minutes'")
  assert.equal(await slarPulsen(db), false)
})

test('pulsen stannar när ett jobb misslyckas, men de andra jobben körs ändå', async () => {
  const med = <T>(arbete: (k: Client) => Promise<T>) => arbete(db)
  const tyst = console.error
  console.error = () => {}
  await db.query('delete from intern.puls')
  let korda = 0
  const bra = async () => void korda++
  const trasigt = async () => { throw new Error('nekas') }
  assert.deepEqual(await korAlla(med, [['a', bra], ['b', trasigt], ['c', bra]]), { misslyckade: 1 })
  assert.deepEqual([korda, await slarPulsen(db)], [2, false])
  assert.deepEqual(await korAlla(med, [['a', bra]]), { misslyckade: 0 })
  assert.equal(await slarPulsen(db), true)
  console.error = tyst
})

test('en enda avsändare kan inte tysta alla andras felrapporter', async () => {
  const svar = []
  for (let i = 0; i < 8; i++) svar.push(await farRapportera(db, '2001:db8::1'))
  assert.deepEqual(svar, [true, true, true, true, true, false, false, false])
  assert.equal(await farRapportera(db, '2001:db8::2'), true)
  for (let i = 0; i < 120; i++) await farRapportera(db, `2001:db8::a${i}`)
  assert.equal(await farRapportera(db, '2001:db8::b'), false, 'men taket för alla tillsammans finns kvar')
})
