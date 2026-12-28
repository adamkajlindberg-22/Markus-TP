import { handelse, kuvert, lasDsn, loggrader } from './felrapport.ts'

const TIO_MINUTER = 10 * 60 * 1000
const skickade = new Map<string, number>()
export const glomSkickade = () => skickade.clear()

/** Samma fel rapporteras högst en gång var tionde minut, så att ett avbrott inte ger tusen rapporter. */
function nyligen(nyckel: string) {
  const nu = Date.now()
  for (const [k, tid] of skickade) if (tid < nu - TIO_MINUTER) skickade.delete(k)
  if (skickade.has(nyckel)) return true
  skickade.set(nyckel, nu)
  return false
}

type Plattform = { get?: () => { waitUntil?: (arbete: Promise<unknown>) => void } | undefined }

/**
 * Skriver felet i serverns logg och skickar en tvättad rapport om SENTRY_DSN är satt. Kastar aldrig, och ingen
 * behöver vänta på svaret. En driftmiljö som stänger av servern efter varje anrop får veta att den ska vänta.
 */
export function larma(vad: string, fel?: unknown, mer?: Parameters<typeof handelse>[2]): Promise<void> {
  console.error(vad + (fel === undefined ? '' : `\n${loggrader(fel)}`))
  const sentry = lasDsn(process.env.SENTRY_DSN)
  if (!sentry) return Promise.resolve()
  const h = handelse(vad, fel, mer)
  const sist = h.exception.values.at(-1)!
  if (nyligen(`${sist.type} ${sist.value}`)) return Promise.resolve()
  const arbete = fetch(sentry.till, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-sentry-envelope' },
    body: kuvert(h, sentry.dsn),
    signal: AbortSignal.timeout(5000),
  }).then(
    async (svar) => {
      await svar.body?.cancel()
      if (!svar.ok) console.error(`Felrapporten togs inte emot (${svar.status})`)
    },
    (orsak) => console.error(`Felrapporten gick inte att skicka\n${loggrader(orsak)}`),
  )
  const plattform = (globalThis as Record<symbol, unknown>)[Symbol.for('@next/request-context')] as Plattform | undefined
  plattform?.get?.()?.waitUntil?.(arbete)
  return arbete
}
