import 'server-only'
import { categoryLabel } from '../lib/category.ts'
import type { FinancingItemData, FinancingKind } from '../lib/financing.ts'
import { simpleOverview, type SimpleOverview } from '../lib/simple.ts'
import { analyze, periodIndex, type FinancialSummary, type OperationKind, type Periodicity } from '../lib/finance.ts'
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
  /** simple monthly analytics: payback, loans, cash on hand */
  simple: SimpleOverview
  /** period containing today's date (periods after it are planned); null if today is outside all periods */
  todayIndex: number | null
  /** last income date and last expense or investment date (YYYY-MM-DD) */
  lastIncome: string | null
  lastCost: string | null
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
    /** operation generated automatically from a Financing entry */
    item: { id: string; kind: FinancingKind; name: string } | null
  }[]
  financing: (FinancingItemData & { id: string })[]
}

const lastDate = (ops: { date: Date }[]) =>
  ops.length ? new Date(Math.max(...ops.map((o) => o.date.getTime()))).toISOString().slice(0, 10) : null

/**
 * Loads the project with its operations and computes all indicators (the caller checks access).
 * periodicity is the analysis step chosen on the page; if omitted, the one last saved in the project.
 */
export async function loadProjectAnalytics(projectId: string, periodicity?: Periodicity): Promise<ProjectAnalytics> {
  const project = await db.project.findUniqueOrThrow({
    where: { id: projectId },
    include: {
      owner: { select: { name: true } },
      operations: {
        include: { category: true, item: { select: { id: true, kind: true, name: true } } },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      },
      financing: { orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] },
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
    simple: simpleOverview(
      project.operations.map((o) => ({ date: o.date, type: o.type, amount: Number(o.amountBase) })),
      project.financing.map((x) => ({
        kind: x.kind,
        name: x.name,
        amount: Number(x.amount),
        date: x.date,
        rate: x.rate === null ? null : Number(x.rate),
        months: x.months,
        graceMonths: x.graceMonths,
        method: x.method,
        upfront: x.upfront === null ? null : Number(x.upfront),
        share: x.share === null ? null : Number(x.share),
      })),
    ),
    todayIndex: (() => {
      const now = new Date()
      if (now < project.startDate) return null
      const i = periodIndex(project.startDate, now, periodicity ?? project.periodicity)
      return i < summary.periods.length ? i : null
    })(),
    lastIncome: lastDate(project.operations.filter((o) => o.type === 'INCOME')),
    lastCost: lastDate(project.operations.filter((o) => o.type !== 'INCOME')),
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
      item: o.item,
    })),
    financing: project.financing.map((x) => ({
      id: x.id,
      kind: x.kind,
      name: x.name,
      amount: Number(x.amount),
      date: x.date,
      rate: x.rate === null ? null : Number(x.rate),
      months: x.months,
      graceMonths: x.graceMonths,
      method: x.method,
      upfront: x.upfront === null ? null : Number(x.upfront),
      share: x.share === null ? null : Number(x.share),
    })),
  }
}
