// Ställföreträdare för Supabase på den här datorn: skickar /auth/v1 vidare till inloggningstjänsten
// och lämnar ut mejlmallarna. Startas av lokal-konto.ts.
import { readFile } from 'node:fs/promises'
import { createServer, request } from 'node:http'

const [port, authport] = process.argv.slice(2).map(Number)

createServer(async (fraga, svar) => {
  const adress = fraga.url ?? '/'
  const mall = /^\/mallar\/([a-z-]+\.html)$/.exec(adress)
  if (mall) {
    const html = await readFile(new URL(`../supabase/mallar/${mall[1]}`, import.meta.url)).catch(() => null)
    svar.writeHead(html ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }).end(html)
    return
  }
  if (!adress.startsWith('/auth/v1/')) {
    svar.writeHead(404).end()
    return
  }
  const vidare = request(
    { host: '127.0.0.1', port: authport, path: adress.slice('/auth/v1'.length), method: fraga.method, headers: fraga.headers },
    (r) => {
      svar.writeHead(r.statusCode ?? 502, r.headers)
      r.pipe(svar)
    },
  )
  vidare.on('error', () => svar.headersSent || svar.writeHead(502).end())
  fraga.pipe(vidare)
}).listen(port, '127.0.0.1')
