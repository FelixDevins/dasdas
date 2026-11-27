import nodemailer from 'nodemailer'
import { config } from './config.js'

let transporter = null

/**
 * Sends transactional e-mail when SMTP_URL is configured.
 * Returns false when delivery is not configured — callers must not pretend it worked.
 */
export async function sendMail({ to, subject, text }) {
  if (!config.smtp.url) return false
  try {
    transporter ||= nodemailer.createTransport(config.smtp.url)
    await transporter.sendMail({ from: config.smtp.from, to, subject, text })
    return true
  } catch (err) {
    console.error('[mail] falha no envio:', err.message)
    return false
  }
}
