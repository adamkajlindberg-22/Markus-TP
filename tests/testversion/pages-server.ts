import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'

/** Svarar som GitHub Pages: sidan ligger i en undermapp, okända adresser ger 404.html och inget annat än GET går. */
const [mapp = 'testversion', bas = '/Markus-TP', port = '3200'] = process.argv.slice(2)
const TYP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.json': 'application/json',
}

createServer((req, res) => {
  const { pathname, search } = new URL(req.url ?? '/', 'http://pages')
  const skicka = (status: number, fil: string) => {
    res.writeHead(status, { 'Content-Type': TYP[extname(fil)] ?? 'application/octet-stream' })
    createReadStream(fil).pipe(res)
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
  const saknas = () => skicka(404, join(mapp, '404.html'))
  if (pathname !== bas && !pathname.startsWith(`${bas}/`)) return res.writeHead(404).end('Utanför sidan')
  const fil = join(mapp, normalize(decodeURIComponent(pathname.slice(bas.length)) || '/'))
  if (existsSync(fil) && statSync(fil).isDirectory()) {
    if (!pathname.endsWith('/')) return res.writeHead(301, { Location: `${pathname}/${search}` }).end()
    const index = join(fil, 'index.html')
    return existsSync(index) ? skicka(200, index) : saknas()
  }
  if (existsSync(fil)) return skicka(200, fil)
  return existsSync(`${fil}.html`) ? skicka(200, `${fil}.html`) : saknas()
}).listen(Number(port), '127.0.0.1')
