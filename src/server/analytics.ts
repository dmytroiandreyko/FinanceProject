import 'server-only'
import { categoryLabel } from '../lib/category.ts'
import type { FinancingItemData, FinancingKind } from '../lib/financing.ts'
import { simpleOverview, type SimpleOverview } from '../lib/simple.ts'
import { analyze, periodIndex, type FinancialSummary, type OperationKind, type Periodicity } from '../lib/finance.ts'
import { computeTaxes, lineDate, type TaxKind, type TaxRegime } from '../lib/taxes.ts'
import { ctx } from './context.ts'
import { db } from './db.ts'
import { t } from './i18n.ts'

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
  /** tax settings, staff and the monthly tax/payroll lines added to the analytics as expenses */
  taxes: {
    regime: TaxRegime
    payrollInOps: boolean
    employees: { id: string; role: string; count: number; salary: number; startDate: string; endDate: string | null }[]
    lines: { month: string; kind: TaxKind; amount: number }[]
  }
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
      employees: { orderBy: [{ startDate: 'asc' }, { createdAt: 'asc' }] },
    },
  })
  const discountRate = Number(project.discountRate)
  const locale = ctx().locale
  const realOps = project.operations.map((o) => ({ date: o.date, type: o.type, amount: Number(o.amountBase) }))
  const employees = project.employees.map((e) => ({ ...e, salary: Number(e.salary) }))
  // taxes and payroll are derived from the operations on every load, so they always follow the income
  const taxLines = computeTaxes({
    regime: project.taxRegime,
    start: project.startDate,
    operations: realOps,
    employees,
    payrollInOps: project.payrollInOps,
  })
  const allOps = [...realOps, ...taxLines.map((l) => ({ date: lineDate(l), type: 'EXPENSE' as const, amount: l.amount }))]
  const summary = analyze(
    allOps,
    { start: project.startDate, periodicity: periodicity ?? project.periodicity, annualDiscountRate: discountRate, locale },
  )

  const cats = new Map<string, { name: string; type: OperationKind; total: number }>()
  for (const o of project.operations) {
    const c = cats.get(o.categoryId) ?? { name: categoryLabel(o.category, locale), type: o.type, total: 0 }
    c.total += Number(o.amountBase)
    cats.set(o.categoryId, c)
  }
  for (const l of taxLines) {
    const c = cats.get(`tax:${l.kind}`) ?? { name: t(`tax.kind.${l.kind}`), type: 'EXPENSE' as const, total: 0 }
    c.total += l.amount
    cats.set(`tax:${l.kind}`, c)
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
      allOps,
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
    taxes: {
      regime: project.taxRegime,
      payrollInOps: project.payrollInOps,
      employees: employees.map((e) => ({
        id: e.id,
        role: e.role,
        count: e.count,
        salary: e.salary,
        startDate: e.startDate.toISOString().slice(0, 10),
        endDate: e.endDate ? e.endDate.toISOString().slice(0, 10) : null,
      })),
      lines: taxLines.map((l) => ({ month: l.month.toISOString().slice(0, 10), kind: l.kind, amount: l.amount })),
    },
  }
}
