'use server'

import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { NEW_CATEGORY, visibleCategoriesWhere } from '../lib/category.ts'
import { MAX_REPEATS, repeatDates } from '../lib/recurrence.ts'
import { idSchema, operationSchema } from '../lib/schemas.ts'
import { requireProjectAccess } from '../server/access.ts'
import { formAction, guard, UserError } from '../server/action-utils.ts'
import { audit } from '../server/audit.ts'
import { db } from '../server/db.ts'
import { t } from '../server/i18n.ts'
import { getCrossRate } from '../server/nbu.ts'

const schema = operationSchema.extend({
  operationId: z.preprocess((v) => (v === '' ? undefined : v), idSchema.optional()),
})

/**
 * Operation category: picked from the list or a new one typed by the user.
 * A new one becomes the project owner's own category; if the name already exists, the existing one is used.
 */
async function resolveCategory(categoryId: string, newName: string, type: 'INCOME' | 'EXPENSE' | 'INVESTMENT', ownerId: string) {
  if (categoryId !== NEW_CATEGORY) {
    const category = await db.category.findFirst({ where: { id: categoryId, ...visibleCategoriesWhere(ownerId) } })
    if (!category || !category.isActive || category.type !== type) throw new UserError(t('err.category'))
    return category.id
  }
  if (newName.length < 2) throw new UserError(t('err.newCategory'))
  const same = await db.category.findFirst({
    where: {
      type,
      AND: [
        visibleCategoriesWhere(ownerId),
        { OR: [{ name: { equals: newName, mode: 'insensitive' } }, { nameEn: { equals: newName, mode: 'insensitive' } }] },
      ],
    },
  })
  if (same) {
    if (!same.isActive) await db.category.update({ where: { id: same.id }, data: { isActive: true } })
    return same.id
  }
  const created = await db.category.create({ data: { name: newName, type, ownerId } })
  return created.id
}

/** Create or edit an operation; the amount is converted to the project currency at the NBU rate */
export const saveOperationAction = formAction(schema, async (data) => {
  const { user, project } = await requireProjectAccess(data.projectId, 'write')

  const categoryId = await resolveCategory(data.categoryId, data.newCategory, data.type, project.ownerId)

  const tabFor = data.type === 'INVESTMENT' ? 'funding' : 'operations'
  const toBase = async (date: Date) => {
    let rate = 1
    try {
      rate = await getCrossRate(data.currency, project.currency, date)
    } catch {
      throw new UserError(t('err.nbu'))
    }
    return {
      type: data.type,
      categoryId,
      amount: data.amount,
      currency: data.currency,
      exchangeRate: Math.round(rate * 1e6) / 1e6,
      amountBase: Math.round(data.amount * rate * 100) / 100,
      date,
      description: data.description,
    }
  }

  if (data.operationId) {
    const existing = await db.operation.findFirst({ where: { id: data.operationId, projectId: project.id } })
    if (!existing) throw new UserError(t('err.opNotFound'))
    if (existing.itemId) throw new UserError(t('err.opGenerated'))
    await db.operation.update({ where: { id: existing.id }, data: await toBase(data.date) })
    await audit('OPERATION_UPDATE', { entity: 'Operation', entityId: existing.id, details: { projectId: project.id } })
    return { ok: true, message: t('msg.opUpdated'), redirect: `/projects/${project.id}?tab=${tabFor}` }
  }

  if (data.repeat !== 'NONE') {
    if (!data.repeatUntil) throw new UserError(t('err.repeatUntil'))
    const dates = repeatDates(data.date, data.repeatUntil, data.repeat)
    if (dates === null) throw new UserError(t('err.repeatTooMany', { max: MAX_REPEATS }))
    if (dates.length < 2) throw new UserError(t('err.repeatUntil'))
    const seriesId = randomUUID()
    const rows = []
    for (const date of dates) rows.push(await toBase(date))
    await db.operation.createMany({ data: rows.map((r) => ({ ...r, seriesId, projectId: project.id, createdById: user.id })) })
    await audit('OPERATION_CREATE', { entity: 'Operation', entityId: seriesId, details: { projectId: project.id, series: dates.length } })
    return { ok: true, message: t('msg.opSeriesAdded', { n: dates.length }) }
  }

  const op = await db.operation.create({ data: { ...(await toBase(data.date)), projectId: project.id, createdById: user.id } })
  await audit('OPERATION_CREATE', { entity: 'Operation', entityId: op.id, details: { projectId: project.id } })
  return { ok: true, message: t('msg.opAdded') }
})

export async function deleteOperationAction(projectId: unknown, operationId: unknown) {
  return guard(async () => {
    const pid = idSchema.parse(projectId)
    const oid = idSchema.parse(operationId)
    await requireProjectAccess(pid, 'write')
    const { count } = await db.operation.deleteMany({ where: { id: oid, projectId: pid, itemId: null } })
    if (count === 0) throw new UserError(t('err.opNotFound'))
    await audit('OPERATION_DELETE', { entity: 'Operation', entityId: oid, details: { projectId: pid } })
    return null
  })
}

/** Deletes the whole series of recurring operations (all repetitions at once) */
export async function deleteSeriesAction(projectId: unknown, seriesId: unknown) {
  return guard(async () => {
    const pid = idSchema.parse(projectId)
    const sid = idSchema.parse(seriesId)
    await requireProjectAccess(pid, 'write')
    const { count } = await db.operation.deleteMany({ where: { seriesId: sid, projectId: pid } })
    if (count === 0) throw new UserError(t('err.opNotFound'))
    await audit('OPERATION_DELETE', { entity: 'Operation', entityId: sid, details: { projectId: pid, series: count } })
    return null
  })
}
