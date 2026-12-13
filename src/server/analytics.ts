import 'server-only'
import { categoryLabel } from '../lib/category.ts'
import type { FinancingItemData, FinancingKind } from '../lib/financing.ts'
import { simpleOverview, type SimpleOverview } from '../lib/simple.ts'
import {
  analyze,
  inflationFactor,
  inflationSummary,
  periodIndex,
  type FinancialSummary,
  type InflationSummary,
  type OperationKind,
  type Periodicity,
} from '../lib/finance.ts'
import { categoryMonths, type CategoryMonths } from '../lib/plan-fact.ts'
import { computeTaxes, lineDate, type TaxKind, type TaxRegime, type TaxScenarioInput } from '../lib/taxes.ts'
import { ctx } from './context.ts'
import { db } from './db.ts'
import { getUahRate } from './nbu.ts'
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
    /** earlier date the analysis starts from when operations precede the project start; null otherwise */
    analysisStart: string | null
    ownerName: string
    ownerId: string
    /** expected inflation, % per year; null if not taken into account */
    inflationRate: number | null
    indexOps: boolean
    stage: 'PLANNING' | 'ACTIVE'
    /** YYYY-MM-DD; null while planning */
    launchedAt: string | null
  }
  summary: FinancialSummary
  /** period picked on the analytics tab (index in summary.periods); null: the whole project */
  selectedIndex: number | null
  /** results in start-date money; null if no inflation is set */
  inflation: InflationSummary | null
  /** simple monthly analytics: payback, loans, cash on hand */
  simple: SimpleOverview
  /** period containing today's date (periods after it are planned); null if today is outside all periods */
  todayIndex: number | null
  /** last income date and last expense or investment date (YYYY-MM-DD) */
  lastIncome: string | null
  lastCost: string | null
  /**
   * Monthly flows without taxes plus what is needed to recompute the taxes: risk scenarios change income
   * and expenses and the taxes follow (turnover tax with income, profit tax with profit, fixed ones stay)
   */
  riskBase: {
    income: number[]
    expense: number[]
    investment: number[]
    baseIndex: number
    tax: TaxScenarioInput
  }
  /** every category's amounts by month (operations and taxes): the basis of plan vs fact */
  categoryMonths: CategoryMonths[]
  /** category totals of the selected period (or of the whole project) */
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
    /** UAH per unit of the project currency used for the hryvnia-denominated taxes; null if unknown (taxes then use 1:1) */
    uahPerUnit: number | null
  }
}

/**
 * UAH price of one unit of the project currency for the fixed taxes: today's NBU rate,
 * or, if the NBU is unreachable, the latest rate stored on a hryvnia operation of the project.
 */
async function uahRateFor(currency: 'UAH' | 'USD' | 'EUR', ops: { currency: string; exchangeRate: unknown; date: Date }[]): Promise<number | null> {
  if (currency === 'UAH') return 1
  try {
    return await getUahRate(currency, new Date())
  } catch {
    // ops are sorted newest first; exchangeRate converts UAH to the project currency
    const uah = ops.find((o) => o.currency === 'UAH' && Number(o.exchangeRate) > 0)
    return uah ? 1 / Number(uah.exchangeRate) : null
  }
}

const lastDate = (ops: { date: Date }[]) =>
  ops.length ? new Date(Math.max(...ops.map((o) => o.date.getTime()))).toISOString().slice(0, 10) : null

/**
 * Loads the project with its operations and computes all indicators (the caller checks access).
 * periodicity is the analysis step chosen on the page; if omitted, the one last saved in the project.
 * at is the index of one period to show category totals for; out-of-range values mean the whole project.
 */
export async function loadProjectAnalytics(projectId: string, periodicity?: Periodicity, at?: number | null): Promise<ProjectAnalytics> {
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
  // operations dated before the project start would all be lumped into its first period,
  // so the analysis starts at the earliest operation or hire instead
  const start = new Date(
    Math.min(
      project.startDate.getTime(),
      ...project.operations.map((o) => o.date.getTime()),
      ...project.employees.map((e) => e.startDate.getTime()),
    ),
  )
  const locale = ctx().locale
  const inflation = project.inflationRate === null ? null : Number(project.inflationRate)
  // indexing: entered income/expenses and salaries are in start-date prices and grow with inflation;
  // investments and Financing-generated payments (loan schedules, contracts) stay as entered
  const indexed = inflation !== null && inflation > 0 && project.indexOps
  // only forecasts grow: anything up to today is a real amount already paid in today's or earlier money.
  // Prices are counted from the later of the project start and the current month, so changing the inflation
  // setting never alters past figures (and the plan vs actual comparison of them)
  const now = new Date()
  const priceBase = new Date(Math.max(project.startDate.getTime(), Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)))
  const grow = (d: Date) => (indexed && d > now ? inflationFactor(priceBase, d, inflation) : 1)
  const amountOf = (o: (typeof project.operations)[number]) =>
    Number(o.amountBase) * (o.type !== 'INVESTMENT' && !o.itemId ? grow(o.date) : 1)
  const baseOps = project.operations.map((o) => ({ date: o.date, type: o.type, amount: amountOf(o) }))
  const uahPerUnit = await uahRateFor(project.currency, project.operations)
  const employees = project.employees.map((e) => ({ ...e, salary: Number(e.salary) }))
  // taxes and payroll are derived from the operations on every load, so they always follow the income
  const taxLines = computeTaxes({
    regime: project.taxRegime,
    start,
    operations: baseOps,
    employees,
    payrollInOps: project.payrollInOps,
    salaryIndex: indexed ? (month) => grow(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0))) : undefined,
    uahPerUnit: uahPerUnit ?? 1,
  })
  const allOps = [...baseOps, ...taxLines.map((l) => ({ date: lineDate(l), type: 'EXPENSE' as const, amount: l.amount }))]
  const step = periodicity ?? project.periodicity
  const summary = analyze(allOps, { start, periodicity: step, annualDiscountRate: discountRate, locale, valuationDate: project.startDate })

  // monthly flows before taxes, aligned with summary.monthly
  const months = summary.monthly.length
  const riskIncome = new Array<number>(months).fill(0)
  const riskExpense = new Array<number>(months).fill(0)
  const riskInvestment = new Array<number>(months).fill(0)
  for (const o of baseOps) {
    const m = periodIndex(start, o.date, 'MONTH')
    if (m >= months) continue
    if (o.type === 'INCOME') riskIncome[m] += o.amount
    else if (o.type === 'EXPENSE') riskExpense[m] += o.amount
    else riskInvestment[m] += o.amount
  }
  const startMonth = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1))
  const riskBase: ProjectAnalytics['riskBase'] = {
    income: riskIncome,
    expense: riskExpense,
    investment: riskInvestment,
    baseIndex: summary.baseIndex,
    tax: {
      regime: project.taxRegime,
      start: startMonth.toISOString().slice(0, 10),
      income: riskIncome,
      expense: riskExpense,
      employees: employees.map((e) => ({
        count: e.count,
        salary: e.salary,
        startDate: e.startDate.toISOString().slice(0, 10),
        endDate: e.endDate ? e.endDate.toISOString().slice(0, 10) : null,
      })),
      payrollInOps: project.payrollInOps,
      uahPerUnit: uahPerUnit ?? 1,
      salaryIndex: Array.from({ length: months }, (_, m) =>
        indexed ? grow(new Date(Date.UTC(startMonth.getUTCFullYear(), startMonth.getUTCMonth() + m + 1, 0))) : 1,
      ),
    },
  }

  const selectedIndex = at !== undefined && at !== null && Number.isInteger(at) && at >= 0 && at < summary.periods.length ? at : null
  const inSelected = (d: Date) => selectedIndex === null || periodIndex(start, d, step) === selectedIndex
  const cats = new Map<string, { name: string; type: OperationKind; total: number }>()
  for (const o of project.operations) {
    if (!inSelected(o.date)) continue
    const c = cats.get(o.categoryId) ?? { name: categoryLabel(o.category, locale), type: o.type, total: 0 }
    c.total += amountOf(o)
    cats.set(o.categoryId, c)
  }
  for (const l of taxLines) {
    if (!inSelected(lineDate(l))) continue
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
      analysisStart: start < project.startDate ? start.toISOString().slice(0, 10) : null,
      ownerName: project.owner.name,
      ownerId: project.ownerId,
      inflationRate: inflation,
      indexOps: project.indexOps,
      stage: project.stage,
      launchedAt: project.launchedAt ? project.launchedAt.toISOString().slice(0, 10) : null,
    },
    summary,
    riskBase,
    selectedIndex,
    categoryMonths: categoryMonths([
      ...project.operations.map((o) => ({
        key: o.categoryId,
        name: categoryLabel(o.category, locale),
        type: o.type,
        date: o.date,
        amount: amountOf(o),
      })),
      ...taxLines.map((l) => ({ key: `tax:${l.kind}`, name: t(`tax.kind.${l.kind}`), type: 'EXPENSE' as const, date: lineDate(l), amount: l.amount })),
    ]),
    inflation:
      inflation === null
        ? null
        : inflationSummary(summary, { rate: inflation, indexed, annualDiscountRate: discountRate, periodicity: step }),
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
      if (now < start) return null
      const i = periodIndex(start, now, periodicity ?? project.periodicity)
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
      uahPerUnit,
    },
  }
}
