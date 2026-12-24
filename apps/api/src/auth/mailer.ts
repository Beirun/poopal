import nodemailer from 'nodemailer'
import { config } from '../lib/config'

const transport = nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  secure: false,
})

export async function sendMail(message: { to: string; subject: string; text: string }) {
  await transport.sendMail({ from: 'Poopal <no-reply@poopal.test>', ...message })
}
