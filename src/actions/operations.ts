'use server'

import { z } from 'zod'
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

/** Створення або редагування операції; сума перераховується у валюту проєкту за курсом НБУ */
export const saveOperationAction = formAction(schema, async (data) => {
  const { user, project } = await requireProjectAccess(data.projectId, 'write')

  const category = await db.category.findUnique({ where: { id: data.categoryId } })
  if (!category || !category.isActive || category.type !== data.type) {
    throw new UserError(t('err.category'))
  }

  let rate = 1
  try {
    rate = await getCrossRate(data.currency, project.currency, data.date)
  } catch {
    throw new UserError(t('err.nbu'))
  }

  const values = {
    type: data.type,
    categoryId: data.categoryId,
    amount: data.amount,
    currency: data.currency,
    exchangeRate: Math.round(rate * 1e6) / 1e6,
    amountBase: Math.round(data.amount * rate * 100) / 100,
    date: data.date,
    description: data.description,
  }

  if (data.operationId) {
    const existing = await db.operation.findFirst({ where: { id: data.operationId, projectId: project.id } })
    if (!existing) throw new UserError(t('err.opNotFound'))
    await db.operation.update({ where: { id: existing.id }, data: values })
    await audit('OPERATION_UPDATE', { entity: 'Operation', entityId: existing.id, details: { projectId: project.id } })
    return { ok: true, message: t('msg.opUpdated'), redirect: `/projects/${project.id}?tab=operations` }
  }

  const op = await db.operation.create({ data: { ...values, projectId: project.id, createdById: user.id } })
  await audit('OPERATION_CREATE', { entity: 'Operation', entityId: op.id, details: { projectId: project.id } })
  return { ok: true, message: t('msg.opAdded') }
})

export async function deleteOperationAction(projectId: unknown, operationId: unknown) {
  return guard(async () => {
    const pid = idSchema.parse(projectId)
    const oid = idSchema.parse(operationId)
    await requireProjectAccess(pid, 'write')
    const { count } = await db.operation.deleteMany({ where: { id: oid, projectId: pid } })
    if (count === 0) throw new UserError(t('err.opNotFound'))
    await audit('OPERATION_DELETE', { entity: 'Operation', entityId: oid, details: { projectId: pid } })
    return null
  })
}
