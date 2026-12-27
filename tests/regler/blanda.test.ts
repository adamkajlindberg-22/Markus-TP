import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blanda } from '../../lib/blanda.ts'
import { HEM } from '../stod/hem.ts'

const ordning = (fro: string) => blanda(HEM, fro).map((h) => h.slug)

test('var och en får alla hem i en egen ordning, som är densamma varje gång', () => {
  assert.deepEqual(ordning('ena'), ordning('ena'))
  assert.notDeepEqual(ordning('ena'), ordning('andra'))
  assert.deepEqual(ordning('ena').toSorted(), HEM.map((h) => h.slug).toSorted())
})

test('ordningen säger inget om någon annans ordning', () => {
  // Varje hem hamnar lika ofta på varje plats, så en gemensam träff visar inte vad den andra redan har sett.
  const forst = new Map<string, number>()
  for (let i = 0; i < 3800; i++) {
    const [h] = ordning(`person ${i}`)
    forst.set(h!, (forst.get(h!) ?? 0) + 1)
  }
  assert.equal(forst.size, HEM.length)
  for (const antal of forst.values()) assert.ok(antal > 130 && antal < 280, String(antal))
})
