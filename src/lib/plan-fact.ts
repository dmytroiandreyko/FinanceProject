/**
 * Plan vs fact. The plan is a frozen snapshot of the project's monthly amounts per category
 * (taken when the owner fixes the plan); the fact is the same breakdown of the current data.
 * Only months up to the current one are compared: later months have no fact yet.
 * Pure functions, no DB access.
 */

export type FlowType = 'INCOME' | 'EXPENSE' | 'INVESTMENT'

/** One category's amounts by month ("YYYY-MM" → amount in the project currency) */
export interface CategoryMonths {
  key: string
  name: string
  type: FlowType
  months: Record<string, number>
}

export interface Amounts {
  income: number
  expense: number
  investment: number
  /** income − expenses */
  profit: number
}

export interface PlanFactMonth {
  month: string
  plan: Amounts
  fact: Amounts
  /** the current month: its fact is still incomplete */
  partial: boolean
}

export interface PlanFactCategory {
  key: string
  name: string
  type: FlowType
  plan: number
  fact: number
  /** fact − plan */
  diff: number
  /** deviation from plan, %; null when nothing was planned */
  pct: number | null
  /** the deviation is bad for the business: less income or more spending than planned */
  unfavorable: boolean
}

export interface PlanFact {
  months: PlanFactMonth[]
  categories: PlanFactCategory[]
  plan: Amounts
  fact: Amounts
  /** share of planned income actually earned, %; null when no income was planned */
  incomeDone: number | null
  /** share of the planned expense budget actually spent, %; null when no expenses were planned */
  expenseUsed: number | null
}

const round2 = (x: number) => Math.round(x * 100) / 100

export const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`

const empty = (): Amounts => ({ income: 0, expense: 0, investment: 0, profit: 0 })

function add(a: Amounts, type: FlowType, amount: number) {
  if (type === 'INCOME') a.income += amount
  else if (type === 'EXPENSE') a.expense += amount
  else a.investment += amount
  a.profit = a.income - a.expense
}

const roundAmounts = (a: Amounts): Amounts => ({
  income: round2(a.income),
  expense: round2(a.expense),
  investment: round2(a.investment),
  profit: round2(a.profit),
})

/** Groups amounts by category and month */
export function categoryMonths(items: { key: string; name: string; type: FlowType; date: Date; amount: number }[]): CategoryMonths[] {
  const map = new Map<string, CategoryMonths>()
  for (const it of items) {
    const c = map.get(it.key) ?? { key: it.key, name: it.name, type: it.type, months: {} }
    const m = monthKey(it.date)
    c.months[m] = round2((c.months[m] ?? 0) + it.amount)
    map.set(it.key, c)
  }
  return [...map.values()]
}

/** Compares the plan snapshot with the current data for every month up to `until` (inclusive) */
export function comparePlanFact(plan: CategoryMonths[], fact: CategoryMonths[], until: string): PlanFact {
  const monthSet = new Set<string>()
  for (const c of [...plan, ...fact]) for (const m of Object.keys(c.months)) if (m <= until) monthSet.add(m)
  const months = [...monthSet].sort()

  const byMonth = new Map(months.map((m) => [m, { plan: empty(), fact: empty() }]))
  const cats = new Map<string, { key: string; name: string; type: FlowType; plan: number; fact: number }>()
  const collect = (list: CategoryMonths[], side: 'plan' | 'fact') => {
    for (const c of list) {
      const row = cats.get(c.key) ?? { key: c.key, name: c.name, type: c.type, plan: 0, fact: 0 }
      // the current name wins over the one saved in the plan (categories can be renamed)
      if (side === 'fact') row.name = c.name
      for (const [m, amount] of Object.entries(c.months)) {
        const slot = byMonth.get(m)
        if (!slot) continue
        add(slot[side], c.type, amount)
        row[side] += amount
      }
      cats.set(c.key, row)
    }
  }
  collect(plan, 'plan')
  collect(fact, 'fact')

  const total = { plan: empty(), fact: empty() }
  for (const s of byMonth.values()) {
    for (const side of ['plan', 'fact'] as const) {
      total[side].income += s[side].income
      total[side].expense += s[side].expense
      total[side].investment += s[side].investment
    }
  }
  total.plan.profit = total.plan.income - total.plan.expense
  total.fact.profit = total.fact.income - total.fact.expense

  const categories = [...cats.values()]
    .filter((c) => Math.abs(c.plan) > 0.004 || Math.abs(c.fact) > 0.004)
    .map((c) => {
      const diff = c.fact - c.plan
      return {
        key: c.key,
        name: c.name,
        type: c.type,
        plan: round2(c.plan),
        fact: round2(c.fact),
        diff: round2(diff),
        pct: Math.abs(c.plan) > 0.004 ? round2((diff / c.plan) * 100) : null,
        unfavorable: c.type === 'INCOME' ? diff < -0.004 : diff > 0.004,
      }
    })
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))

  return {
    months: months.map((m) => ({
      month: m,
      plan: roundAmounts(byMonth.get(m)!.plan),
      fact: roundAmounts(byMonth.get(m)!.fact),
      partial: m === until,
    })),
    categories,
    plan: roundAmounts(total.plan),
    fact: roundAmounts(total.fact),
    incomeDone: total.plan.income > 0 ? round2((total.fact.income / total.plan.income) * 100) : null,
    expenseUsed: total.plan.expense > 0 ? round2((total.fact.expense / total.plan.expense) * 100) : null,
  }
}
