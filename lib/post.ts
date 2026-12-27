import nodemailer, { type NodemailerError } from 'nodemailer'
import { brev } from './anmalan.ts'
import type { Skicka } from './anmalan-sql.ts'
import { Mejlfel, type SkickaBevakning } from './bevakning-sql.ts'
import { SAJT_URL } from './sajt.ts'

type Brev = { amne: string; text: string; html?: string; svara?: string; /** Adress som stänger av mejlen med ett anrop. */ avregistrera?: string }

type Val = {
  till?: string
  /** Så länge servern får vara tyst, i millisekunder. */
  talamod?: number
  /** Anropas när hela mejlet har lämnats över och bara kvittot återstår. */
  overlamnat?: () => void
}

/** Mejlar till inkorgen i ANMALAN_TILL om inget annat sägs. Kastar ett fel om mejlet inte togs emot. */
async function mejla({ amne, text, html, svara, avregistrera }: Brev, { till = process.env.ANMALAN_TILL, talamod = 8000, overlamnat }: Val = {}) {
  const { MEJL_SERVER, MEJL_FRAN } = process.env
  if (!MEJL_SERVER || !MEJL_FRAN || !till) throw Object.assign(new Error('MEJL_SERVER, MEJL_FRAN eller ANMALAN_TILL saknas. Se .env.example.'), { code: 'ECONFIG' })
  const post = nodemailer.createTransport({ url: MEJL_SERVER, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: talamod, logger: overlamnat ? lyssnaEfterMejlet(overlamnat) : false })
  const svar = await post.sendMail({
    from: MEJL_FRAN,
    to: till,
    subject: amne,
    text,
    html,
    replyTo: svara,
    // Ger mejlprogram en egen knapp för att avregistrera sig, enligt RFC 8058.
    ...(avregistrera && { headers: { 'List-Unsubscribe': `<${avregistrera}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }),
  })
  if (svar.rejected.length) throw new Error('Mejltjänsten tog inte emot mejlet')
}

export const mejlaMarkus: Skicka = (anmalan) => mejla(brev(anmalan, SAJT_URL))

/** Biblioteket berättar bara i sin logg när hela mejlet är överlämnat. Det provas i tests/regler/post.test.ts. */
function lyssnaEfterMejlet(overlamnat: () => void) {
  const tyst = () => {}
  const info = (rad: unknown) => {
    if (typeof rad === 'object' && rad !== null && 'tnx' in rad && rad.tnx === 'message' && 'outByteCount' in rad) overlamnat()
  }
  return { level: tyst, trace: tyst, debug: tyst, info, warn: tyst, error: tyst, fatal: tyst }
}

/** Fel som gäller hela mejltjänsten och inte den som skulle få mejlet. */
const TJANSTEN = new Set(['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS', 'ETLS', 'EPROTOCOL', 'EAUTH', 'ENOAUTH', 'EOAUTH2', 'EPROXY', 'ECONFIG'])

/** Mejlar en besökare. Servern får två minuter på sig att kvittera, eftersom ingen sitter och väntar. */
export const mejlaBevakning: SkickaBevakning = async (till, bevakning) => {
  let overlamnat = false
  try {
    await mejla(bevakning, { till, talamod: 120_000, overlamnat: () => (overlamnat = true) })
  } catch (fel) {
    const { code, responseCode } = fel as NodemailerError
    if (!code || !TJANSTEN.has(code)) throw fel
    throw new Mejlfel(overlamnat && !responseCode ? 'oklart' : 'tjansten', fel)
  }
}

export const mejlaHamtfel = (fel: string) =>
  mejla({
    amne: 'Hemmen gick inte att hämta från Mäklarringen',
    text: `${fel}\n\nInget på din sida har ändrats. De senaste uppgifterna ligger kvar.\n${
      process.env.HAMTA_HEM === 'ja' ? 'Sidan försöker igen av sig själv om en timme.' : 'Försök igen med knappen Hämta nu.'
    }\nGår det fel flera gånger i rad får du bara det här mejlet.\n\nSe läget: ${SAJT_URL}/admin`,
  })
