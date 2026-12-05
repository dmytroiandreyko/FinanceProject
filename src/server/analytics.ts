import 'server-only'
import { categoryLabel } from '../lib/category.ts'
import { analyze, type FinancialSummary, type OperationKind, type Periodicity } from '../lib/finance.ts'
import { ctx } from './context.ts'
import { db } from './db.ts'

export interface ProjectAnalytics {
  project: {
    id: string
    name: string
    description: string
    currency: string
    discountRate: number
    periodicity: Periodicity
    startDate: string
    ownerName: string
    ownerId: string
  }
  summary: FinancialSummary
  byCategory: { name: string; type: OperationKind; total: number }[]
  operations: {
    id: string
    date: string
    type: OperationKind
    category: string
    categoryId: string
    amount: number
    currency: string
    exchangeRate: number
    amountBase: number
    description: string
    seriesId: string | null
  }[]
}

/** Завантажує проєкт з операціями та рахує всі показники (доступ перевіряє викликач) */
/**
 * Завантажує проєкт з операціями та рахує всі показники (доступ перевіряє викликач).
 * periodicity — крок аналізу, вибраний на сторінці; без нього — останній збережений у проєкті.
 */
export async function loadProjectAnalytics(projectId: string, periodicity?: Periodicity): Promise<ProjectAnalytics> {
  const project = await db.project.findUniqueOrThrow({
    where: { id: projectId },
    include: {
      owner: { select: { name: true } },
      operations: { include: { category: true }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] },
    },
  })
  const discountRate = Number(project.discountRate)
  const locale = ctx().locale
  const summary = analyze(
    project.operations.map((o) => ({ date: o.date, type: o.type, amount: Number(o.amountBase) })),
    { start: project.startDate, periodicity: periodicity ?? project.periodicity, annualDiscountRate: discountRate, locale },
  )

  const cats = new Map<string, { name: string; type: OperationKind; total: number }>()
  for (const o of project.operations) {
    const c = cats.get(o.categoryId) ?? { name: categoryLabel(o.category, locale), type: o.type, total: 0 }
    c.total += Number(o.amountBase)
    cats.set(o.categoryId, c)
  }

  return {
    project: {
      id: project.id,
      name: project.name,
      description: project.description,
      currency: project.currency,
      discountRate,
      periodicity: periodicity ?? project.periodicity,
      startDate: project.startDate.toISOString().slice(0, 10),
      ownerName: project.owner.name,
      ownerId: project.ownerId,
    },
    summary,
    byCategory: [...cats.values()]
      .map((c) => ({ ...c, total: Math.round(c.total * 100) / 100 }))
      .sort((a, b) => b.total - a.total),
    operations: project.operations.map((o) => ({
      id: o.id,
      date: o.date.toISOString().slice(0, 10),
      type: o.type,
      category: categoryLabel(o.category, locale),
      categoryId: o.categoryId,
      amount: Number(o.amount),
      currency: o.currency,
      exchangeRate: Number(o.exchangeRate),
      amountBase: Number(o.amountBase),
      description: o.description,
      seriesId: o.seriesId,
    })),
  }
}
