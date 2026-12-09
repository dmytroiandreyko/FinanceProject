import 'server-only'
import nodemailer, { type Transporter } from 'nodemailer'
import { t } from './i18n.ts'

let transporter: Transporter | null = null

function getTransporter() {
  if (!process.env.SMTP_HOST) return null
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  })
  return transporter
}

export function appUrl(path = ''): string {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '') + path
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

async function send(to: string, subject: string, text: string, link: string, button: string) {
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px">
    <h2 style="color:#0f172a">Forecasta</h2>
    <p>${escapeHtml(text)}</p>
    <p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#4f46e5;color:#fff;border-radius:8px;text-decoration:none">${escapeHtml(button)}</a></p>
    <p style="color:#64748b;font-size:12px">${escapeHtml(t('mail.fallback'))} ${link}</p>
  </div>`
  const tr = getTransporter()
  if (!tr) {
    // development mode: SMTP is not configured, so the email is printed to the console
    console.log(`\n[mail] → ${to}\n  ${subject}\n  ${text}\n  ${link}\n`)
    return
  }
  await tr.sendMail({ from: process.env.MAIL_FROM, to, subject, text: `${text}\n\n${link}`, html })
}

/** Emails are sent in the language the user is using at the time of the action */
export const mail = {
  verifyEmail: (to: string, token: string) =>
    send(to, t('mail.verify.subject'), t('mail.verify.text'), appUrl(`/verify-email?token=${token}`), t('mail.verify.button')),
  resetPassword: (to: string, token: string) =>
    send(to, t('mail.reset.subject'), t('mail.reset.text'), appUrl(`/reset-password?token=${token}`), t('mail.reset.button')),
  invite: (to: string, project: string, inviter: string, token: string | null) =>
    send(
      to,
      t('mail.invite.subject', { project }),
      t('mail.invite.text', { project, inviter }),
      token ? appUrl(`/register?invite=${token}`) : appUrl('/shared'),
      token ? t('mail.invite.register') : t('mail.invite.open'),
    ),
}
