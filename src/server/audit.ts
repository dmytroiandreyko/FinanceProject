import 'server-only'
import { ctx } from './context.ts'
import { db } from './db.ts'

export type AuditAction =
  | 'AUTH_REGISTER'
  | 'AUTH_LOGIN'
  | 'AUTH_LOGIN_FAILED'
  | 'AUTH_VERIFY_RESENT'
  | 'AUTH_LOGOUT'
  | 'AUTH_EMAIL_VERIFIED'
  | 'AUTH_PASSWORD_RESET_REQUEST'
  | 'AUTH_PASSWORD_RESET'
  | 'AUTH_GOOGLE_LOGIN'
  | 'PROJECT_CREATE'
  | 'PROJECT_UPDATE'
  | 'PROJECT_DELETE'
  | 'OPERATION_CREATE'
  | 'OPERATION_UPDATE'
  | 'OPERATION_DELETE'
  | 'FINANCING_SAVE'
  | 'FINANCING_DELETE'
  | 'ACCESS_GRANT'
  | 'ACCESS_REVOKE'
  | 'ACCESS_INVITE'
  | 'REPORT_EXPORT'
  | 'ADMIN_USER_ROLE'
  | 'ADMIN_USER_BLOCK'
  | 'ADMIN_CATEGORY_CREATE'
  | 'ADMIN_CATEGORY_UPDATE'
  | 'ACCESS_DENIED'

/**
 * Запис у журнал аудиту. Журнал не містить фінансових сум —
 * адміністратор, який його переглядає, не має доступу до фінансових даних.
 */
export async function audit(
  action: AuditAction,
  data: { entity?: string; entityId?: string; details?: Record<string, unknown>; userId?: string | null } = {},
) {
  let userId = data.userId
  let ip: string | null = null
  try {
    const c = ctx()
    if (userId === undefined) userId = c.user?.id ?? null
    ip = c.ip
  } catch {
    /* поза контекстом запиту (наприклад, seed) */
  }
  try {
    await db.auditLog.create({
      data: {
        action,
        entity: data.entity,
        entityId: data.entityId,
        details: (data.details ?? undefined) as never,
        userId: userId ?? null,
        ip,
      },
    })
  } catch (e) {
    console.error('[audit] failed to write log', e)
  }
}
