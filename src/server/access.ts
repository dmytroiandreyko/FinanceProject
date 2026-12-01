import 'server-only'
import { audit } from './audit.ts'
import { AccessError, requireUser } from './auth.ts'
import type { SessionUser } from './context.ts'
import { db } from './db.ts'

export type ProjectPermission = 'read' | 'write'

/**
 * RBAC на рівні проєкту:
 *  - USER     — повний доступ лише до власних проєктів;
 *  - ANALYST  — тільки читання проєктів, до яких надано доступ;
 *  - ADMIN    — не має доступу до фінансових даних.
 */
export async function requireProjectAccess(projectId: string, permission: ProjectPermission) {
  const user = requireUser('USER', 'ANALYST')
  const project = await db.project.findUnique({
    where: { id: projectId },
    include: { access: { where: { userId: user.id }, select: { userId: true } } },
  })
  if (!project) throw new AccessError('Проєкт не знайдено')

  const isOwner = project.ownerId === user.id && user.role === 'USER'
  const isAnalyst = user.role === 'ANALYST' && project.access.length > 0
  const allowed = permission === 'write' ? isOwner : isOwner || isAnalyst
  if (!allowed) {
    await audit('ACCESS_DENIED', { entity: 'Project', entityId: projectId, details: { permission } })
    throw new AccessError('Проєкт не знайдено або доступ заборонено')
  }
  return { user, project, isOwner }
}

/** Проєкти, доступні користувачу для перегляду */
export function visibleProjectsWhere(user: SessionUser) {
  if (user.role === 'USER') return { ownerId: user.id }
  if (user.role === 'ANALYST') return { access: { some: { userId: user.id } } }
  return { id: '__none__' }
}
