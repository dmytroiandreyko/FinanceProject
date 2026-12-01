'use server'

import { idSchema, shareSchema } from '../lib/schemas.ts'
import { requireProjectAccess } from '../server/access.ts'
import { formAction, guard, UserError } from '../server/action-utils.ts'
import { audit } from '../server/audit.ts'
import { randomToken, sha256 } from '../server/crypto.ts'
import { db } from '../server/db.ts'
import { mail } from '../server/mail.ts'

/** Надання аналітику доступу до проєкту (лише перегляд) */
export const shareProjectAction = formAction(shareSchema, async ({ projectId, email }) => {
  const { user, project } = await requireProjectAccess(projectId, 'write')
  if (email === user.email) throw new UserError('Не можна надати доступ самому собі')

  const target = await db.user.findUnique({ where: { email } })
  if (target) {
    if (target.role !== 'ANALYST') {
      throw new UserError('Доступ можна надати лише обліковому запису з роллю «Аналітик»')
    }
    await db.projectAccess.upsert({
      where: { projectId_userId: { projectId, userId: target.id } },
      create: { projectId, userId: target.id },
      update: {},
    })
    await mail.invite(email, project.name, user.name, null)
    await audit('ACCESS_GRANT', { entity: 'Project', entityId: projectId, details: { analystId: target.id } })
    return { ok: true, message: `Доступ надано: ${target.name}` }
  }

  // користувача ще немає — надсилаємо запрошення на реєстрацію
  const token = randomToken()
  await db.projectInvite.create({
    data: { projectId, email, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 7 * 86400_000) },
  })
  await mail.invite(email, project.name, user.name, token)
  await audit('ACCESS_INVITE', { entity: 'Project', entityId: projectId })
  return { ok: true, message: `Запрошення надіслано на ${email}` }
})

export async function revokeAccessAction(projectId: unknown, userId: unknown) {
  return guard(async () => {
    const pid = idSchema.parse(projectId)
    const uid = idSchema.parse(userId)
    await requireProjectAccess(pid, 'write')
    await db.projectAccess.deleteMany({ where: { projectId: pid, userId: uid } })
    await audit('ACCESS_REVOKE', { entity: 'Project', entityId: pid, details: { analystId: uid } })
    return null
  })
}

export async function cancelInviteAction(projectId: unknown, inviteId: unknown) {
  return guard(async () => {
    const pid = idSchema.parse(projectId)
    const iid = idSchema.parse(inviteId)
    await requireProjectAccess(pid, 'write')
    await db.projectInvite.deleteMany({ where: { id: iid, projectId: pid, acceptedAt: null } })
    return null
  })
}
