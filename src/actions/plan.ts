'use server'

import { idSchema } from '../lib/schemas.ts'
import { requireProjectAccess } from '../server/access.ts'
import { guard, UserError } from '../server/action-utils.ts'
import { loadProjectAnalytics } from '../server/analytics.ts'
import { audit } from '../server/audit.ts'
import { db } from '../server/db.ts'
import { t } from '../server/i18n.ts'

/** Freezes the current monthly amounts per category as the project's plan */
async function snapshot(projectId: string) {
  const { categoryMonths } = await loadProjectAnalytics(projectId)
  const data = JSON.parse(JSON.stringify(categoryMonths))
  await db.planBaseline.upsert({
    where: { projectId },
    create: { projectId, data },
    update: { data, createdAt: new Date() },
  })
  return categoryMonths.length
}

/** The business starts: the forecast becomes the plan, and from now on real amounts are entered */
export async function launchProjectAction(projectId: unknown) {
  return guard(async () => {
    const id = idSchema.parse(projectId)
    const { project } = await requireProjectAccess(id, 'write')
    if (project.stage === 'ACTIVE') throw new UserError(t('err.alreadyLaunched'))
    const categories = await snapshot(id)
    await db.project.update({ where: { id }, data: { stage: 'ACTIVE', launchedAt: new Date() } })
    await audit('PROJECT_LAUNCH', { entity: 'Project', entityId: id, details: { categories } })
    return { redirect: `/projects/${id}?tab=plan` }
  })
}

/** Back to planning: the plan snapshot is dropped */
export async function unlaunchProjectAction(projectId: unknown) {
  return guard(async () => {
    const id = idSchema.parse(projectId)
    await requireProjectAccess(id, 'write')
    await db.$transaction([
      db.planBaseline.deleteMany({ where: { projectId: id } }),
      db.project.update({ where: { id }, data: { stage: 'PLANNING', launchedAt: null } }),
    ])
    await audit('PROJECT_UNLAUNCH', { entity: 'Project', entityId: id })
    return null
  })
}

/** Re-plan a running business: replace the plan with the current data */
export async function savePlanAction(projectId: unknown) {
  return guard(async () => {
    const id = idSchema.parse(projectId)
    const { project } = await requireProjectAccess(id, 'write')
    if (project.stage !== 'ACTIVE') throw new UserError(t('err.notLaunched'))
    const categories = await snapshot(id)
    await audit('PLAN_SAVE', { entity: 'Project', entityId: id, details: { categories } })
    return null
  })
}
