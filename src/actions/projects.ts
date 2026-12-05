'use server'

import { idSchema, projectSchema } from '../lib/schemas.ts'
import { requireProjectAccess } from '../server/access.ts'
import { formAction, guard, UserError } from '../server/action-utils.ts'
import { audit } from '../server/audit.ts'
import { requireUser } from '../server/auth.ts'
import { db } from '../server/db.ts'
import { t } from '../server/i18n.ts'

export const createProjectAction = formAction(projectSchema, async (data) => {
  const user = requireUser('USER')
  const project = await db.project.create({ data: { ...data, ownerId: user.id } })
  await audit('PROJECT_CREATE', { entity: 'Project', entityId: project.id })
  // одразу на вкладку, з якої починається робота з новим проєктом
  return { ok: true, redirect: `/projects/${project.id}?tab=funding` }
})

export const updateProjectAction = formAction(projectSchema.extend({ projectId: idSchema }), async ({ projectId, ...data }) => {
  const { project } = await requireProjectAccess(projectId, 'write')
  if (data.currency !== project.currency) {
    const count = await db.operation.count({ where: { projectId } })
    if (count > 0) throw new UserError(t('err.currencyLocked'))
  }
  await db.project.update({ where: { id: projectId }, data })
  await audit('PROJECT_UPDATE', { entity: 'Project', entityId: projectId })
  return { ok: true, message: t('msg.saved') }
})

export async function deleteProjectAction(projectId: unknown) {
  return guard(async () => {
    const id = idSchema.parse(projectId)
    await requireProjectAccess(id, 'write')
    await db.project.delete({ where: { id } })
    await audit('PROJECT_DELETE', { entity: 'Project', entityId: id })
    return { redirect: '/projects' }
  })
}
