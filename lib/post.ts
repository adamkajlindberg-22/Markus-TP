import nodemailer from 'nodemailer'
import { brev } from './anmalan.ts'
import type { Skicka } from './anmalan-sql.ts'
import type { SkickaBevakning } from './bevakning-sql.ts'
import { SAJT_URL } from './sajt.ts'

type Brev = { amne: string; text: string; html?: string; svara?: string; /** Adress som stänger av mejlen med ett anrop. */ avregistrera?: string }

/** Mejlar till inkorgen i ANMALAN_TILL om inget annat sägs. Kastar ett fel om mejlet inte togs emot. */
async function mejla({ amne, text, html, svara, avregistrera }: Brev, till = process.env.ANMALAN_TILL) {
  const { MEJL_SERVER, MEJL_FRAN } = process.env
  if (!MEJL_SERVER || !MEJL_FRAN || !till) throw new Error('MEJL_SERVER, MEJL_FRAN eller ANMALAN_TILL saknas. Se .env.example.')
  const post = nodemailer.createTransport({ url: MEJL_SERVER, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000 })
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

export const mejlaBevakning: SkickaBevakning = (till, bevakning) => mejla(bevakning, till)

export const mejlaHamtfel = (fel: string) =>
  mejla({
    amne: 'Hemmen gick inte att hämta från Mäklarringen',
    text: `${fel}\n\nInget på din sida har ändrats. De senaste uppgifterna ligger kvar.\n${
      process.env.HAMTA_HEM === 'ja' ? 'Sidan försöker igen av sig själv om en timme.' : 'Försök igen med knappen Hämta nu.'
    }\nGår det fel flera gånger i rad får du bara det här mejlet.\n\nSe läget: ${SAJT_URL}/admin`,
  })
