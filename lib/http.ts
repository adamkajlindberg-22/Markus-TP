import 'server-only'

/** Svar om en viss besökare får aldrig sparas av webbläsaren eller på vägen dit. */
export const svara = (data: object, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

const MAX_STORLEK = 500_000

/**
 * Läser ett anrop från sidans egna formulär. Kravet på JSON hindrar andra webbplatser från att
 * skicka något i besökarens namn, eftersom webbläsaren då måste fråga om lov först.
 */
export async function lasJson(req: Request): Promise<Record<string, unknown> | Response> {
  if (!req.headers.get('content-type')?.startsWith('application/json')) return svara({ fel: 'Fel format.' }, 415)
  const text = await req.text()
  if (text.length > MAX_STORLEK) return svara({ fel: 'För mycket på en gång.' }, 413)
  try {
    const v: unknown = JSON.parse(text)
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) return v as Record<string, unknown>
  } catch {
    // Samma svar som för annat som inte går att läsa.
  }
  return svara({ fel: 'Fel format.' }, 400)
}

/** Besökarens nätadress enligt servern framför sidan. Används bara för att räkna försök. */
export const avsandare = (h: Headers) => h.get('x-forwarded-for')?.split(',')[0]?.trim() || 'okänd'

export const arUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)
