'use server'

import { FINANCING_CATEGORIES, generateOperations, type FinancingCategory } from '../lib/financing.ts'
import { financingSchema, idSchema } from '../lib/schemas.ts'
import { requireProjectAccess } from '../server/access.ts'
import { formAction, guard, UserError } from '../server/action-utils.ts'
import { audit } from '../server/audit.ts'
import { db } from '../server/db.ts'
import { t } from '../server/i18n.ts'

/** Системна категорія для згенерованих операцій; створюється, якщо її ще немає */
async function systemCategory(key: FinancingCategory): Promise<string> {
  const [name, nameEn, type] = FINANCING_CATEGORIES[key]
  const found = await db.category.findFirst({ where: { name, type, ownerId: null } })
  if (found) {
    if (!found.isActive) await db.category.update({ where: { id: found.id }, data: { isActive: true } })
    return found.id
  }
  return (await db.category.create({ data: { name, nameEn, type } })).id
}

/**
 * Створення або редагування запису «Фінансування».
 * Операції запису щоразу перестворюються, тому зміна ставки чи строку одразу видна в аналітиці.
 */
export const saveFinancingAction = formAction(financingSchema, async (data) => {
  const { user, project } = await requireProjectAccess(data.projectId, 'write')
  const values = {
    kind: data.kind,
    name: data.name || t(`fin.kind.${data.kind}`),
    amount: data.amount,
    date: data.date,
    rate: data.rate ?? null,
    months: data.months ?? null,
    graceMonths: data.graceMonths,
    method: data.kind === 'LOAN' ? (data.method ?? 'ANNUITY') : null,
    upfront: data.upfront ?? null,
    share: data.share ?? null,
  }

  const generated = generateOperations(values)
  const categoryIds = new Map<FinancingCategory, string>()
  for (const g of generated) if (!categoryIds.has(g.category)) categoryIds.set(g.category, await systemCategory(g.category))

  if (data.itemId) {
    const existing = await db.financingItem.findFirst({ where: { id: data.itemId, projectId: project.id } })
    if (!existing) throw new UserError(t('err.itemNotFound'))
  }

  const item = await db.$transaction(async (tx) => {
    const saved = data.itemId
      ? await tx.financingItem.update({ where: { id: data.itemId }, data: values })
      : await tx.financingItem.create({ data: { ...values, projectId: project.id } })
    await tx.operation.deleteMany({ where: { itemId: saved.id } })
    if (generated.length) {
      await tx.operation.createMany({
        data: generated.map((g) => ({
          projectId: project.id,
          itemId: saved.id,
          type: FINANCING_CATEGORIES[g.category][2],
          categoryId: categoryIds.get(g.category)!,
          amount: g.amount,
          currency: project.currency,
          exchangeRate: 1,
          amountBase: g.amount,
          date: g.date,
          description: g.description,
          createdById: user.id,
        })),
      })
    }
    return saved
  })

  await audit('FINANCING_SAVE', { entity: 'FinancingItem', entityId: item.id, details: { projectId: project.id, kind: data.kind, operations: generated.length } })
  return {
    ok: true,
    message: t(data.itemId ? 'msg.itemUpdated' : 'msg.itemAdded', { n: generated.length }),
    redirect: data.itemId ? `/projects/${project.id}?tab=funding&item=${item.id}` : undefined,
  }
})

export async function deleteFinancingAction(projectId: unknown, itemId: unknown) {
  return guard(async () => {
    const pid = idSchema.parse(projectId)
    const iid = idSchema.parse(itemId)
    await requireProjectAccess(pid, 'write')
    const { count } = await db.financingItem.deleteMany({ where: { id: iid, projectId: pid } })
    if (count === 0) throw new UserError(t('err.itemNotFound'))
    await audit('FINANCING_DELETE', { entity: 'FinancingItem', entityId: iid, details: { projectId: pid } })
    return null
  })
}
