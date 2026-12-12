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
  | 'REVIEW_SAVE'
  | 'PLAN_SAVE'
  | 'PROJECT_LAUNCH'
  | 'PROJECT_UNLAUNCH'
  | 'ADMIN_ANNOUNCEMENT_CREATE'
  | 'ADMIN_ANNOUNCEMENT_UPDATE'
  | 'ADMIN_ANNOUNCEMENT_DELETE'
  | 'REVIEW_DELETE'
  | 'OPERATION_CREATE'
  | 'OPERATION_UPDATE'
  | 'OPERATION_DELETE'
  | 'FINANCING_SAVE'
  | 'FINANCING_DELETE'
  | 'TAX_SETTINGS_SAVE'
  | 'EMPLOYEE_SAVE'
  | 'EMPLOYEE_DELETE'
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
 * Writes an audit log entry. The log holds no financial amounts:
 * the admin who reads it has no access to financial data.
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
    /* outside a request context (e.g. seed) */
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
