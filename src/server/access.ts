import 'server-only'
import { audit } from './audit.ts'
import { AccessError, requireUser } from './auth.ts'
import type { SessionUser } from './context.ts'
import { db } from './db.ts'
import { t } from './i18n.ts'

export type ProjectPermission = 'read' | 'write'

/**
 * Project-level RBAC:
 *  - USER     — full access to own projects only;
 *  - ANALYST  — read-only access to shared projects;
 *  - ADMIN    — no access to financial data.
 */
export async function requireProjectAccess(projectId: string, permission: ProjectPermission) {
  const user = requireUser('USER', 'ANALYST')
  const project = await db.project.findUnique({
    where: { id: projectId },
    include: { access: { where: { userId: user.id }, select: { userId: true } } },
  })
  if (!project) throw new AccessError(t('err.projectNotFound'))

  const isOwner = project.ownerId === user.id && user.role === 'USER'
  const isAnalyst = user.role === 'ANALYST' && project.access.length > 0
  const allowed = permission === 'write' ? isOwner : isOwner || isAnalyst
  if (!allowed) {
    await audit('ACCESS_DENIED', { entity: 'Project', entityId: projectId, details: { permission } })
    throw new AccessError(t('err.projectNotFound'))
  }
  return { user, project, isOwner }
}

/** Projects the user may view */
export function visibleProjectsWhere(user: SessionUser) {
  if (user.role === 'USER') return { ownerId: user.id }
  if (user.role === 'ANALYST') return { access: { some: { userId: user.id } } }
  return { id: '__none__' }
}
