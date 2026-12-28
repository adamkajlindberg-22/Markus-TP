import { randomUUID } from 'node:crypto'

const LANGST = 400

/** Koden i adressen till ett sveprum är en inbjudan till den som läser den. */
const utanKod = (text: string) => text.replace(/\/svep\/[a-z0-9]{12}\b/g, '/svep/[kod]')

/**
 * Tar bort sådant som kan vara en personuppgift ur en feltext: mejladresser, telefonnummer, id, koder till sveprum,
 * adressers tillägg och text inom citattecken som någon kan ha skrivit. Namn på tabeller och regler får vara kvar.
 */
export const tvatta = (text: string) =>
  utanKod(text)
    .replace(/(https?:\/\/[^\s?#"')]+)[?#][^\s"')]*/g, '$1')
    .replace(/[^\s"'<>()=,;:]+@[^\s"'<>()=,;:]+/g, '[mejl]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[id]')
    .replace(/: "[^"]*"/g, ': […]')
    .replace(/"(?![\w.-]*")[^"]*"/g, '[…]')
    // Ett datum är inte ett telefonnummer.
    .replace(/\+?\d[\d\s-]{6,}\d/g, (x) => (/^\d{4}-\d\d-\d\d$/.test(x) || x.replace(/\D/g, '').length < 8 ? x : '[nummer]'))
    .slice(0, LANGST)

type Ram = { function: string; filename: string; lineno: number; colno: number; in_app: true }
type Undantag = { type: string; value: string; stacktrace?: { frames: Ram[] } }

/** "/srv/app/.next/server/a.js" blir ".next/server/a.js", så att mappen på servern inte följer med. */
const kortFil = (fil: string) => {
  const vag = utanKod(fil).replace(/^(file|https?):\/\/[^/]*/, '')
  return (/(?:\.next|_next|node_modules)\/.*$/.exec(vag) ?? /(?:.*\/)((?:lib|app|components|scripts)\/.*)$/.exec(vag)?.slice(1) ?? [vag])[0]!
}

/** Raderna i stacken, äldst först. Radernas egen text tas aldrig med. */
function ramar(stack: string | undefined): Ram[] {
  const rader = (stack ?? '').split('\n').flatMap((rad): Ram[] => {
    // Chrome och Node skriver "at namn (fil:rad:kolumn)", Safari och Firefox "namn@fil:rad:kolumn".
    const m = /^\s*(?:at (?:async )?)?(?:(.*?)(?: \(|@))?((?:file|https?|\/)[^\s()]*?):(\d+):(\d+)/.exec(rad)
    return m ? [{ function: tvatta(m[1] || '?'), filename: kortFil(m[2]!), lineno: Number(m[3]), colno: Number(m[4]), in_app: true }] : []
  })
  return rader.slice(0, 30).reverse()
}

const undantag = (fel: unknown, fore = ''): Undantag[] => {
  const e = fel instanceof Error ? fel : null
  const text = e ? e.message : typeof fel === 'string' ? fel : fel ? 'Okänt fel' : ''
  const frames = ramar(e?.stack)
  const den = { type: tvatta(e?.name || 'Fel'), value: [fore, tvatta(text)].filter(Boolean).join(': '), ...(frames.length && { stacktrace: { frames } }) }
  return [...(e?.cause instanceof Error ? undantag(e.cause) : []), den]
}

const koden = (fel: unknown) =>
  typeof fel === 'object' && fel !== null && 'code' in fel && /^\w{1,40}$/.test(String(fel.code)) ? String(fel.code) : null

/** Felet för serverns egen logg. Databasens detaljer utelämnas, eftersom de kan innehålla hela rader. */
export function loggrader(fel: unknown): string {
  if (!(fel instanceof Error)) return tvatta(typeof fel === 'string' ? fel : 'Okänt fel')
  const kod = koden(fel)
  return [
    `${tvatta(fel.name)}${kod ? ` ${kod}` : ''}: ${tvatta(fel.message)}`,
    ...ramar(fel.stack).reverse().map((r) => `  at ${r.function} (${r.filename}:${r.lineno}:${r.colno})`),
    ...(fel.cause === undefined ? [] : [`Orsak: ${loggrader(fel.cause)}`]),
  ].join('\n')
}

type Mer = { sida?: string; platform?: 'node' | 'javascript' }

/** Bara de här uppgifterna skickas. Vem som råkade ut för felet, och vad hen skrev, är aldrig med. */
export function handelse(vad: string, fel: unknown, { sida, platform = 'node' }: Mer = {}) {
  const kod = koden(fel)
  return {
    event_id: randomUUID().replaceAll('-', ''),
    timestamp: Date.now() / 1000,
    platform,
    level: 'error' as const,
    ...(sida && { transaction: tvatta(sida) }),
    tags: { vad: vad.slice(0, 190), ...(kod && { kod }) },
    exception: { values: undantag(fel, vad) },
  }
}

/** Adressen från Sentry, eller null om den saknas eller är fel. Okrypterat går bara till den egna datorn. */
export function lasDsn(dsn: string | undefined): { dsn: string; till: string } | null {
  if (!dsn || !URL.canParse(dsn)) return null
  const { protocol, username, hostname, host, pathname } = new URL(dsn)
  const projekt = pathname.slice(1)
  const lokal = protocol === 'http:' && hostname === '127.0.0.1'
  if (!(protocol === 'https:' || lokal) || !username || !/^\d+$/.test(projekt)) return null
  return { dsn, till: `${protocol}//${host}/api/${projekt}/envelope/` }
}

/** Ett meddelande i Sentrys format: tre rader JSON. */
export const kuvert = (h: ReturnType<typeof handelse>, dsn: string) =>
  [{ event_id: h.event_id, sent_at: new Date().toISOString(), dsn }, { type: 'event' }, h].map((x) => JSON.stringify(x)).join('\n')
