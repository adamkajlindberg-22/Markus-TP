import nodemailer from 'nodemailer'
import { brev } from './anmalan.ts'
import type { Skicka } from './anmalan-sql.ts'
import { SAJT_URL } from './sajt.ts'

/** Mejlar en anmälan till inkorgen i ANMALAN_TILL. Kastar ett fel om den inte togs emot. */
export const mejlaMarkus: Skicka = async (anmalan) => {
  const { MEJL_SERVER, MEJL_FRAN, ANMALAN_TILL } = process.env
  if (!MEJL_SERVER || !MEJL_FRAN || !ANMALAN_TILL) throw new Error('MEJL_SERVER, MEJL_FRAN eller ANMALAN_TILL saknas. Se .env.example.')
  const post = nodemailer.createTransport({ url: MEJL_SERVER, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 8000 })
  const { amne, text, svara } = brev(anmalan, SAJT_URL)
  const svar = await post.sendMail({ from: MEJL_FRAN, to: ANMALAN_TILL, subject: amne, text, replyTo: svara })
  if (svar.rejected.length) throw new Error('Mejltjänsten tog inte emot anmälan')
}
