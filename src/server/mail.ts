import 'server-only'
import nodemailer, { type Transporter } from 'nodemailer'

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
  return (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, '') + path
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

async function send(to: string, subject: string, text: string, link: string, button: string) {
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px">
    <h2 style="color:#0f172a">FinProject</h2>
    <p>${escapeHtml(text)}</p>
    <p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#4f46e5;color:#fff;border-radius:8px;text-decoration:none">${escapeHtml(button)}</a></p>
    <p style="color:#64748b;font-size:12px">Якщо кнопка не працює, відкрийте посилання: ${link}</p>
  </div>`
  const t = getTransporter()
  if (!t) {
    // режим розробки: SMTP не налаштовано — лист виводиться в консоль
    console.log(`\n[mail] → ${to}\n  Тема: ${subject}\n  ${text}\n  ${link}\n`)
    return
  }
  await t.sendMail({ from: process.env.MAIL_FROM, to, subject, text: `${text}\n\n${link}`, html })
}

export const mail = {
  verifyEmail: (to: string, token: string) =>
    send(
      to,
      'Підтвердження email',
      'Дякуємо за реєстрацію! Підтвердіть, будь ласка, адресу електронної пошти.',
      appUrl(`/verify-email?token=${token}`),
      'Підтвердити email',
    ),
  resetPassword: (to: string, token: string) =>
    send(
      to,
      'Скидання пароля',
      'Ви запросили скидання пароля. Посилання дійсне 1 годину.',
      appUrl(`/reset-password?token=${token}`),
      'Встановити новий пароль',
    ),
  invite: (to: string, projectName: string, inviter: string, token: string | null) =>
    send(
      to,
      `Запрошення до проєкту «${projectName}»`,
      `${inviter} надав(ла) вам доступ аналітика до проєкту «${projectName}».`,
      token ? appUrl(`/register?invite=${token}`) : appUrl('/shared'),
      token ? 'Зареєструватися та переглянути' : 'Відкрити проєкт',
    ),
}
