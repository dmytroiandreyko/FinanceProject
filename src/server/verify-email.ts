import 'server-only'
import { audit } from './audit.ts'
import { sha256 } from './crypto.ts'
import { db } from './db.ts'

/** Підтвердження email за токеном із листа (викликається під час рендеру сторінки) */
export async function verifyEmailToken(raw: string | null): Promise<boolean> {
  if (!raw || raw.length > 100) return false
  const token = await db.authToken.findUnique({ where: { tokenHash: sha256(raw) } })
  if (!token || token.type !== 'EMAIL_VERIFY' || token.usedAt || token.expiresAt < new Date()) return false
  await db.$transaction([
    db.user.update({ where: { id: token.userId }, data: { emailVerified: new Date() } }),
    db.authToken.update({ where: { id: token.id }, data: { usedAt: new Date() } }),
  ])
  await audit('AUTH_EMAIL_VERIFIED', { userId: token.userId })
  return true
}
