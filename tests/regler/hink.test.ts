import { test } from 'node:test'
import assert from 'node:assert/strict'
import { laddaUpp } from '../../lib/hink.ts'

const lagring = (...svar: ({ status?: number } | null)[]) => {
  const namn: string[] = []
  const upload = async (n: string) => ({ error: svar[namn.push(n) - 1] })
  return { namn, klient: { storage: { from: () => ({ upload }) } } as unknown as Parameters<typeof laddaUpp>[0] }
}

test('en uppladdning provas en gång till vid ett tillfälligt fel', async () => {
  const { namn, klient } = lagring({ status: 500 }, null)
  assert.equal(await laddaUpp(klient, 'h', Buffer.from('')), `/bilder/egna/${namn[1]}`)
  assert.notEqual(namn[0], namn[1])
})

test('ett nej provas inte igen, och två fel i rad är ett fel', async () => {
  const nej = lagring({ status: 403 }, null)
  await assert.rejects(async () => laddaUpp(nej.klient, 'h', Buffer.from('')))
  assert.equal(nej.namn.length, 1)
  const nere = lagring({ status: 503 }, {}, null)
  await assert.rejects(async () => laddaUpp(nere.klient, 'h', Buffer.from('')))
  assert.equal(nere.namn.length, 2)
})
