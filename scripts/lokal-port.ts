// Ställföreträdare för Supabase på den här datorn: skickar /auth/v1 till inloggningen och /storage/v1
// till bildlagringen, och lämnar ut mejlmallarna. Startas av lokal-konto.ts.
import { readFile } from 'node:fs/promises'
import { createServer, request } from 'node:http'

const [port, authport, lagringsport] = process.argv.slice(2).map(Number)
const TJANSTER = { '/auth/v1': authport, '/storage/v1': lagringsport }

createServer(async (fraga, svar) => {
  const adress = fraga.url ?? '/'
  const mall = /^\/mallar\/([a-z-]+\.html)$/.exec(adress)
  if (mall) {
    const html = await readFile(new URL(`../supabase/mallar/${mall[1]}`, import.meta.url)).catch(() => null)
    svar.writeHead(html ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }).end(html)
    return
  }
  const [vag, till] = Object.entries(TJANSTER).find(([v]) => adress.startsWith(`${v}/`)) ?? []
  if (!vag) {
    svar.writeHead(404).end()
    return
  }
  const headers = { ...fraga.headers }
  // Som i Supabase: anropas lagringen med serverns egen nyckel byts den mot en som lagringen förstår.
  if (headers.authorization === `Bearer ${headers.apikey}`) headers.authorization = `Bearer ${process.env.TJANSTENYCKEL}`
  const vidare = request(
    { host: '127.0.0.1', port: till, path: adress.slice(vag.length), method: fraga.method, headers },
    (r) => {
      svar.writeHead(r.statusCode ?? 502, r.headers)
      r.pipe(svar)
    },
  )
  vidare.on('error', () => svar.headersSent || svar.writeHead(502).end())
  fraga.pipe(vidare)
}).listen(port, '127.0.0.1')
