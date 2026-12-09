import { describe, expect, it } from 'vitest'
import { generateOperations, type FinancingItemData } from './financing.ts'
import { simpleOverview, type SimpleOperation } from './simple.ts'

const d = (s: string) => new Date(s + 'T00:00:00Z')
const item = (x: Partial<FinancingItemData>): FinancingItemData => ({
  kind: 'OTHER', name: 'X', amount: 0, date: d('2026-01-01'), rate: null, months: null, graceMonths: 0, method: null, upfront: null, share: null, ...x,
})

describe('simpleOverview', () => {
  it('окупність: вклали 100 000, заробляємо 30 000 на місяць → окупиться на 4-й місяць', () => {
    const ops: SimpleOperation[] = [{ date: d('2026-01-05'), type: 'INVESTMENT', amount: 100000 }]
    for (let m = 1; m <= 6; m++) {
      ops.push({ date: d(`2026-0${m}-10`), type: 'INCOME', amount: 50000 })
      ops.push({ date: d(`2026-0${m}-20`), type: 'EXPENSE', amount: 20000 })
    }
    const s = simpleOverview(ops, [], d('2026-12-01'))
    expect(s.totalInvested).toBe(100000)
    expect(s.paybackMonth?.toISOString().slice(0, 7)).toBe('2026-04')
    expect(s.paybackMonths).toBe(3) // January → April
    expect(s.avgMonthlyProfit).toBe(30000)
    expect(s.hasFunding).toBe(false)
  })

  it('дохід раз на квартал — середній прибуток ділиться на всі місяці між доходами', () => {
    const ops: SimpleOperation[] = [
      { date: d('2026-01-10'), type: 'INCOME', amount: 90000 },
      { date: d('2026-04-10'), type: 'INCOME', amount: 90000 },
      { date: d('2026-07-10'), type: 'INCOME', amount: 90000 },
    ]
    const s = simpleOverview(ops, [])
    expect(s.monthsWithIncome).toBe(7)
    expect(s.avgMonthlyProfit).toBeCloseTo(270000 / 7, 2)
  })

  it('ще не окупився — показує, скільки бракує', () => {
    const ops: SimpleOperation[] = [
      { date: d('2026-01-05'), type: 'INVESTMENT', amount: 100000 },
      { date: d('2026-02-05'), type: 'INCOME', amount: 30000 },
    ]
    const s = simpleOverview(ops, [])
    expect(s.paybackMonth).toBeNull()
    expect(s.paybackShortfall).toBe(70000)
  })

  it('кредит: дата останнього платежу, залишок боргу на сьогодні, гроші на рахунку', () => {
    const loan = item({ kind: 'LOAN', name: 'Кредит', amount: 60000, rate: 0, months: 6, method: 'ANNUITY' })
    const own = item({ kind: 'OWN_FUNDS', amount: 40000 })
    const ops: SimpleOperation[] = [
      { date: d('2026-01-02'), type: 'INVESTMENT', amount: 100000 },
      ...generateOperations(loan).map((g) => ({ date: g.date, type: 'EXPENSE' as const, amount: g.amount })),
    ]
    const s = simpleOverview(ops, [loan, own], d('2026-04-15'))
    expect(s.loans).toHaveLength(1)
    expect(s.loans[0].monthlyPayment).toBe(10000)
    expect(s.loans[0].lastPayment.toISOString().slice(0, 10)).toBe('2026-07-01')
    expect(s.loans[0].remaining).toBe(30000) // 3 of 6 payments made
    expect(s.loans[0].paidOff).toBe(false)
    expect(s.debtFreeMonth?.toISOString().slice(0, 7)).toBe('2026-07')
    // January: +60,000 loan +40,000 own funds −100,000 investment = 0; then −10,000 debt repayment each month
    expect(s.months[0].cash).toBe(0)
    expect(s.minCash).toBe(-60000)
    expect(s.minCashMonth?.toISOString().slice(0, 7)).toBe('2026-07')
  })

  it('без даних — порожній огляд', () => {
    const s = simpleOverview([], [])
    expect(s.months).toEqual([])
    expect(s.paybackMonth).toBeNull()
  })
})
