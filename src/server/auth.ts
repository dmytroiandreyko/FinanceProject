import 'server-only'
import { audit } from './audit.ts'
import { ctx, parseCookies, serializeCookie, type Role, type SessionUser } from './context.ts'
import { randomToken, sha256 } from './crypto.ts'
import { db } from './db.ts'
import { t } from './i18n.ts'

export const SESSION_COOKIE = 'sid'
const SESSION_TTL_DAYS = 30

/** Помилка доступу — перетворюється на зрозуміле повідомлення в інтерфейсі */
export class AccessError extends Error {
  constructor(message = t('err.forbidden')) {
    super(message)
    this.name = 'AccessError'
  }
}

/** Визначає користувача за cookie сесії (викликається один раз на запит) */
export async function resolveSession(request: Request): Promise<{ user: SessionUser | null; sessionId: string | null }> {
  const token = parseCookies(request.headers.get('cookie'))[SESSION_COOKIE]
  if (!token) return { user: null, sessionId: null }
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: true },
  })
  if (!session || session.expiresAt < new Date() || session.user.isBlocked) {
    return { user: null, sessionId: null }
  }
  const { id, email, name, role } = session.user
  return { user: { id, email, name, role }, sessionId: session.id }
}

export async function createSession(user: SessionUser) {
  const c = ctx()
  const token = randomToken()
  const session = await db.session.create({
    data: {
      tokenHash: sha256(token),
      userId: user.id,
      expiresAt: new Date(Date.now() + SESSION_TTL_DAYS * 86400_000),
      userAgent: c.request.headers.get('user-agent')?.slice(0, 255),
      ip: c.ip,
    },
  })
  c.setCookies.push(serializeCookie(SESSION_COOKIE, token, { maxAge: SESSION_TTL_DAYS * 86400 }))
  c.user = user
  c.sessionId = session.id
}

export async function destroySession() {
  const c = ctx()
  if (c.sessionId) await db.session.deleteMany({ where: { id: c.sessionId } })
  c.setCookies.push(serializeCookie(SESSION_COOKIE, '', { maxAge: 0 }))
  c.user = null
  c.sessionId = null
}

export function currentUser(): SessionUser | null {
  return ctx().user
}

/** Гарантує автентифікацію та (за потреби) одну з ролей. Перевірка лише на сервері. */
export function requireUser(...roles: Role[]): SessionUser {
  const user = ctx().user
  if (!user) throw new AccessError(t('err.loginRequired'))
  if (roles.length > 0 && !roles.includes(user.role)) {
    void audit('ACCESS_DENIED', { details: { required: roles, role: user.role } })
    throw new AccessError()
  }
  return user
}

// ---- просте обмеження частоти спроб входу (захист від перебору паролів) ----
const attempts = new Map<string, { count: number; until: number }>()
const MAX_ATTEMPTS = 5
const WINDOW_MS = 15 * 60 * 1000

export function checkRateLimit(key: string): boolean {
  const a = attempts.get(key)
  if (!a || a.until < Date.now()) return true
  return a.count < MAX_ATTEMPTS
}

export function registerFailure(key: string) {
  const a = attempts.get(key)
  if (!a || a.until < Date.now()) attempts.set(key, { count: 1, until: Date.now() + WINDOW_MS })
  else a.count++
}

export function clearFailures(key: string) {
  attempts.delete(key)
}
