import { TESTVERSION } from '@/lib/testversion.ts'

const HOGST = 3
let antal = 0

/** Berättar för servern om ett fel i sidans egna skript. Fel från webbläsarens tillägg hoppas över. */
export function rapportera(fel: unknown) {
  // Fel med digest kommer från servern, som redan har rapporterat dem.
  if (TESTVERSION || antal >= HOGST || !(fel instanceof Error) || 'digest' in fel) return
  if (!fel.stack?.includes(`${location.origin}/_next/`)) return
  antal++
  fetch('/api/fel', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ namn: fel.name, text: fel.message.slice(0, 500), stack: fel.stack.slice(0, 5000), sida: location.pathname }),
  }).catch(() => {})
}
