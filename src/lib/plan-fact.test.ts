import { describe, expect, it } from 'vitest'
import { categoryMonths, comparePlanFact, type CategoryMonths } from './plan-fact'

const d = (s: string) => new Date(s + 'T00:00:00Z')

describe('categoryMonths', () => {
  it('groups amounts by category and month', () => {
    const r = categoryMonths([
      { key: 'a', name: 'Sales', type: 'INCOME', date: d('2026-01-05'), amount: 100 },
      { key: 'a', name: 'Sales', type: 'INCOME', date: d('2026-01-20'), amount: 50.1 },
      { key: 'a', name: 'Sales', type: 'INCOME', date: d('2026-02-01'), amount: 70 },
    ])
    expect(r).toEqual([{ key: 'a', name: 'Sales', type: 'INCOME', months: { '2026-01': 150.1, '2026-02': 70 } }])
  })
})

describe('comparePlanFact', () => {
  const plan: CategoryMonths[] = [
    { key: 'sales', name: 'Sales', type: 'INCOME', months: { '2026-01': 1000, '2026-02': 1000, '2026-03': 1000 } },
    { key: 'rent', name: 'Rent', type: 'EXPENSE', months: { '2026-01': 300, '2026-02': 300, '2026-03': 300 } },
  ]
  const fact: CategoryMonths[] = [
    { key: 'sales', name: 'Sales (renamed)', type: 'INCOME', months: { '2026-01': 800, '2026-02': 1100, '2026-03': 400 } },
    { key: 'rent', name: 'Rent', type: 'EXPENSE', months: { '2026-01': 300, '2026-02': 350, '2026-03': 300 } },
    { key: 'repair', name: 'Repair', type: 'EXPENSE', months: { '2026-02': 120 } },
  ]

  it('compares only months up to the current one, the current one is partial', () => {
    const r = comparePlanFact(plan, fact, '2026-02')
    expect(r.months.map((m) => [m.month, m.partial])).toEqual([
      ['2026-01', false],
      ['2026-02', true],
    ])
    expect(r.months[0].plan).toEqual({ income: 1000, expense: 300, investment: 0, profit: 700 })
    expect(r.months[0].fact).toEqual({ income: 800, expense: 300, investment: 0, profit: 500 })
    expect(r.plan.profit).toBe(1400)
    expect(r.fact.profit).toBe(1900 - 770)
    expect(r.incomeDone).toBe(95)
    expect(r.expenseUsed).toBeCloseTo(128.33, 2)
  })

  it('category deviations: sorted by size, unplanned items have no %, direction matters', () => {
    const r = comparePlanFact(plan, fact, '2026-02')
    expect(r.categories.map((c) => c.key)).toEqual(['repair', 'sales', 'rent'])
    const [repair, sales, rent] = r.categories
    expect(sales).toMatchObject({ name: 'Sales (renamed)', plan: 2000, fact: 1900, diff: -100, pct: -5, unfavorable: true })
    expect(repair).toMatchObject({ plan: 0, fact: 120, pct: null, unfavorable: true })
    expect(rent).toMatchObject({ diff: 50, pct: 8.33, unfavorable: true })
  })

  it('more income than planned is favorable', () => {
    const r = comparePlanFact(plan, [{ ...fact[0], months: { '2026-01': 1500 } }], '2026-01')
    expect(r.categories.find((c) => c.key === 'sales')).toMatchObject({ diff: 500, unfavorable: false })
  })
})
