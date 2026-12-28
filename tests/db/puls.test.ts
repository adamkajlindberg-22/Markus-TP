import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Client } from 'pg'
import { slaPuls, slarPulsen } from '../../lib/puls-sql.ts'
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
