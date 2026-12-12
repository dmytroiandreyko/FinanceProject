'use server'

import { idSchema, reviewSchema } from '../lib/schemas.ts'
import { requireProjectAccess } from '../server/access.ts'
import { formAction, guard, UserError } from '../server/action-utils.ts'
import { loadProjectAnalytics } from '../server/analytics.ts'
import { audit } from '../server/audit.ts'
import { db } from '../server/db.ts'
import { t } from '../server/i18n.ts'

/** Only an analyst with access to the project writes conclusions on it */
async function requireAnalyst(projectId: string) {
  const { user } = await requireProjectAccess(projectId, 'read')
  if (user.role !== 'ANALYST') throw new UserError(t('err.reviewAnalystOnly'))
  return user
}

/** Create or update the analyst's own conclusion */
export const saveReviewAction = formAction(reviewSchema, async ({ projectId, verdict, text }) => {
  const user = await requireAnalyst(projectId)
  // remember NPV at the time of writing to flag later data changes to the owner
  const { summary } = await loadProjectAnalytics(projectId)
  const data = { verdict, text, npv: summary.npv }
  const review = await db.review.upsert({
    where: { projectId_authorId: { projectId, authorId: user.id } },
    create: { projectId, authorId: user.id, ...data },
    update: data,
  })
  await audit('REVIEW_SAVE', { entity: 'Review', entityId: review.id, details: { projectId, verdict } })
  return { ok: true, message: t('msg.reviewSaved'), redirect: `/projects/${projectId}?tab=overview` }
})

export async function deleteReviewAction(projectId: unknown) {
  return guard(async () => {
    const pid = idSchema.parse(projectId)
    const user = await requireAnalyst(pid)
    const { count } = await db.review.deleteMany({ where: { projectId: pid, authorId: user.id } })
    if (count === 0) throw new UserError(t('err.itemNotFound'))
    await audit('REVIEW_DELETE', { entity: 'Project', entityId: pid })
    return { redirect: `/projects/${pid}?tab=overview` }
  })
}
