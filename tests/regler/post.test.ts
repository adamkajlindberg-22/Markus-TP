import assert from 'node:assert/strict'
import { createServer, type AddressInfo } from 'node:net'
import { test } from 'node:test'
import { Mejlfel } from '../../lib/bevakning-sql.ts'
import { mejlaBevakning } from '../../lib/post.ts'

const BREV = { amne: 'Nytt hem', text: 'Hej', html: '<p>Hej</p>', avregistrera: 'https://sidan.test/api/avregistrera?n=x' }

/** En låtsad mejlserver som svarar på varje kommando, och på själva mejlet med `kvitto`. Null stänger utan svar. */
async function medServer(svara: { rcpt?: string; kvitto: string | null }, gor: () => Promise<void>) {
  const brev: string[] = []
  const server = createServer((s) => {
    let data: string | null = null
    s.on('error', () => {})
    s.write('220 test\r\n')
    s.on('data', (bit) => {
      if (data !== null) {
        data += bit
        if (!data.endsWith('\r\n.\r\n')) return
        brev.push(data)
        data = null
        return svara.kvitto === null ? s.destroy() : s.write(`${svara.kvitto}\r\n`)
      }
      for (const rad of String(bit).trim().split('\r\n')) {
        if (/^RCPT/i.test(rad)) s.write(`${svara.rcpt ?? '250 ok'}\r\n`)
        else if (/^DATA/i.test(rad)) {
          data = ''
          s.write('354 ok\r\n')
        } else if (/^QUIT/i.test(rad)) s.end('221 hej\r\n')
        else s.write('250 ok\r\n')
      }
    })
  })
  await new Promise<void>((klart) => server.listen(0, '127.0.0.1', klart))
  process.env.MEJL_SERVER = `smtp://127.0.0.1:${(server.address() as AddressInfo).port}`
  process.env.MEJL_FRAN = 'sidan@example.test'
  try {
    await gor()
  } finally {
    server.close()
  }
  return brev
}

const felet = async () => {
  try {
    await mejlaBevakning('eva@example.test', BREV)
    return null
  } catch (fel) {
    return fel instanceof Mejlfel ? fel.art : 'mottagaren'
  }
}

test('ett mejl som servern kvitterar är skickat, med en egen knapp för att avregistrera sig', async () => {
  const [brev] = await medServer({ kvitto: '250 mottaget' }, async () => assert.equal(await felet(), null))
  assert.match(brev!, /List-Unsubscribe-Post: List-Unsubscribe=One-Click/)
})

test('försvinner servern efter att ha fått hela mejlet är det oklart om det kom fram', async () => {
  const brev = await medServer({ kvitto: null }, async () => assert.equal(await felet(), 'oklart'))
  assert.equal(brev.length, 1)
})

test('nekas adressen eller mejlet är det mottagaren det gäller', async () => {
  await medServer({ rcpt: '550 finns inte', kvitto: '250 ok' }, async () => assert.equal(await felet(), 'mottagaren'))
  await medServer({ kvitto: '550 nekas' }, async () => assert.equal(await felet(), 'mottagaren'))
})

test('går servern inte att nå är det tjänsten som strular', async () => {
  await medServer({ kvitto: '250 ok' }, async () => {})
  assert.equal(await felet(), 'tjansten')
})
