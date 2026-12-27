import nodemailer from 'nodemailer'
import { brev } from './anmalan.ts'
import type { Skicka } from './anmalan-sql.ts'
import { SAJT_URL } from './sajt.ts'

/** Mejlar till inkorgen i ANMALAN_TILL. Kastar ett fel om mejlet inte togs emot. */
async function mejla({ amne, text, svara }: { amne: string; text: string; svara?: string }) {
  const { MEJL_SERVER, MEJL_FRAN, ANMALAN_TILL } = process.env
  if (!MEJL_SERVER || !MEJL_FRAN || !ANMALAN_TILL) throw new Error('MEJL_SERVER, MEJL_FRAN eller ANMALAN_TILL saknas. Se .env.example.')
  const post = nodemailer.createTransport({ url: MEJL_SERVER, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000 })
  const svar = await post.sendMail({ from: MEJL_FRAN, to: ANMALAN_TILL, subject: amne, text, replyTo: svara })
  if (svar.rejected.length) throw new Error('Mejltjänsten tog inte emot mejlet')
}

export const mejlaMarkus: Skicka = (anmalan) => mejla(brev(anmalan, SAJT_URL))

export const mejlaHamtfel = (fel: string) =>
  mejla({
    amne: 'Hemmen gick inte att hämta från Mäklarringen',
    text: `${fel}\n\nInget på din sida har ändrats. De senaste uppgifterna ligger kvar.\n${
      process.env.HAMTA_HEM === 'ja' ? 'Sidan försöker igen av sig själv om en timme.' : 'Försök igen med knappen Hämta nu.'
    }\nGår det fel flera gånger i rad får du bara det här mejlet.\n\nSe läget: ${SAJT_URL}/admin`,
  })
