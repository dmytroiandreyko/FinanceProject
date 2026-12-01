'use server'

import { forgotSchema, loginSchema, registerSchema, resetSchema } from '../lib/schemas.ts'
import { formAction, UserError } from '../server/action-utils.ts'
import { audit } from '../server/audit.ts'
import { checkRateLimit, clearFailures, createSession, destroySession, registerFailure } from '../server/auth.ts'
import { ctx } from '../server/context.ts'
import { hashPassword, randomToken, sha256, verifyPassword } from '../server/crypto.ts'
import { db } from '../server/db.ts'
import { t } from '../server/i18n.ts'
import { mail } from '../server/mail.ts'

const home = (role: string) => (role === 'ADMIN' ? '/admin/users' : role === 'ANALYST' ? '/shared' : '/dashboard')

async function issueToken(userId: string, type: 'EMAIL_VERIFY' | 'PASSWORD_RESET', ttlMs: number) {
  const token = randomToken()
  await db.authToken.create({
    data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs) },
  })
  return token
}

export const registerAction = formAction(registerSchema, async (data) => {
  if (ctx().user) throw new UserError(t('err.alreadyLoggedIn'))
  const exists = await db.user.findUnique({ where: { email: data.email } })
  if (exists) throw new UserError(t('err.emailTaken'))

  // реєстрація за запрошенням → роль аналітика з доступом до проєкту
  const invite = data.invite
    ? await db.projectInvite.findUnique({ where: { tokenHash: sha256(data.invite) } })
    : null
  const validInvite = invite && !invite.acceptedAt && invite.expiresAt > new Date() && invite.email === data.email

  const user = await db.user.create({
    data: {
      email: data.email,
      name: data.name,
      passwordHash: await hashPassword(data.password),
      role: validInvite ? 'ANALYST' : 'USER',
      // email із запрошення вже підтверджений переходом за посиланням
      emailVerified: validInvite ? new Date() : null,
    },
  })
  await audit('AUTH_REGISTER', { userId: user.id, details: { invite: Boolean(validInvite) } })

  if (validInvite) {
    await db.$transaction([
      db.projectAccess.create({ data: { projectId: invite.projectId, userId: user.id } }),
      db.projectInvite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } }),
    ])
    await createSession({ id: user.id, email: user.email, name: user.name, role: user.role })
    return { ok: true, redirect: '/shared' }
  }

  const token = await issueToken(user.id, 'EMAIL_VERIFY', 24 * 3600_000)
  await mail.verifyEmail(user.email, token)
  return { ok: true, message: t('msg.registered') }
})

export const loginAction = formAction(loginSchema, async (data) => {
  const key = `${ctx().ip}:${data.email}`
  if (!checkRateLimit(key)) throw new UserError(t('err.tooManyAttempts'))

  const user = await db.user.findUnique({ where: { email: data.email } })
  const valid = user?.passwordHash ? await verifyPassword(data.password, user.passwordHash) : false
  if (!user || !valid) {
    registerFailure(key)
    await audit('AUTH_LOGIN_FAILED', { userId: user?.id ?? null, details: { email: data.email } })
    throw new UserError(t('err.badCredentials'))
  }
  if (user.isBlocked) throw new UserError(t('err.blocked'))
  if (!user.emailVerified) {
    // пароль правильний, але email не підтверджено — надсилаємо лист повторно
    // (не частіше ніж раз на 2 хвилини, щоб не засипати скриньку)
    const recent = await db.authToken.findFirst({
      where: { userId: user.id, type: 'EMAIL_VERIFY', createdAt: { gt: new Date(Date.now() - 2 * 60_000) } },
    })
    if (recent) throw new UserError(t('err.notVerified'))
    const token = await issueToken(user.id, 'EMAIL_VERIFY', 24 * 3600_000)
    await mail.verifyEmail(user.email, token)
    await audit('AUTH_VERIFY_RESENT', { userId: user.id })
    throw new UserError(t('err.notVerifiedResent', { email: user.email }))
  }

  clearFailures(key)
  await createSession({ id: user.id, email: user.email, name: user.name, role: user.role })
  await audit('AUTH_LOGIN', { userId: user.id })
  return { ok: true, redirect: data.next ?? home(user.role) }
})

export async function logoutAction() {
  const user = ctx().user
  await destroySession()
  if (user) await audit('AUTH_LOGOUT', { userId: user.id })
  return { redirect: '/' }
}

export const forgotPasswordAction = formAction(forgotSchema, async (data) => {
  const user = await db.user.findUnique({ where: { email: data.email } })
  if (user && !user.isBlocked) {
    const token = await issueToken(user.id, 'PASSWORD_RESET', 3600_000)
    await mail.resetPassword(user.email, token)
    await audit('AUTH_PASSWORD_RESET_REQUEST', { userId: user.id })
  }
  // однакова відповідь, щоб не розкривати наявність облікового запису
  return { ok: true, message: t('msg.resetSent') }
})

export const resetPasswordAction = formAction(resetSchema, async (data) => {
  const token = await db.authToken.findUnique({ where: { tokenHash: sha256(data.token) } })
  if (!token || token.type !== 'PASSWORD_RESET' || token.usedAt || token.expiresAt < new Date()) {
    throw new UserError(t('err.linkInvalid'))
  }
  await db.$transaction([
    db.user.update({ where: { id: token.userId }, data: { passwordHash: await hashPassword(data.password) } }),
    db.authToken.update({ where: { id: token.id }, data: { usedAt: new Date() } }),
    // завершуємо всі активні сесії після зміни пароля
    db.session.deleteMany({ where: { userId: token.userId } }),
  ])
  await audit('AUTH_PASSWORD_RESET', { userId: token.userId })
  return { ok: true, message: t('msg.passwordChanged') }
})
