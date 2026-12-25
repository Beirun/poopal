import nodemailer from 'nodemailer'
import { config } from '../lib/config'

export interface SmtpSettings {
  host: string
  port: number
  user?: string
  password?: string
  /** Opens the connection with TLS. Left out, only port 465 does. */
  secure?: boolean
}

/**
 * How to reach the mail server. Mailpit in development takes plain SMTP with no sign-in. A real provider such
 * as Resend (launch-decisions.md, decision 4) needs a sign-in, and TLS from the start on port 465 or STARTTLS
 * on port 587.
 */
export function transportOptions(smtp: SmtpSettings) {
  return {
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure ?? smtp.port === 465,
    ...(smtp.user ? { auth: { user: smtp.user, pass: smtp.password ?? '' } } : {}),
  }
}

const transport = nodemailer.createTransport(transportOptions(config.smtp))

export async function sendMail(message: { to: string; subject: string; text: string }) {
  await transport.sendMail({ from: config.mailFrom, ...message })
}
