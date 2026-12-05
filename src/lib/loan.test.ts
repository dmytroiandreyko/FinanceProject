import { describe, expect, it } from 'vitest'
import { generateOperations, sourceAmount, upfrontNeed, type FinancingItemData } from './financing.ts'
import { loanSchedule } from './loan.ts'

const start = new Date('2026-01-15T00:00:00Z')

describe('loanSchedule', () => {
  it('ануїтет: 200 000 під 15 % на 6 міс. — рівні платежі ≈ 34 807', () => {
    const s = loanSchedule({ amount: 200000, annualRate: 15, months: 6, method: 'ANNUITY', start })
    expect(s.rows).toHaveLength(6)
    for (const r of s.rows) expect(r.payment).toBeCloseTo(34805, -1)
    expect(s.totalInterest).toBeCloseTo(8840.57, 2)
    expect(s.rows.at(-1)!.balance).toBe(0)
    expect(s.rows.reduce((a, r) => a + r.principal, 0)).toBeCloseTo(200000, 1)
    expect(s.rows[0].date.toISOString().slice(0, 10)).toBe('2026-02-15')
  })

  it('рівними частинами тіла: перший платіж найбільший, відсотки менші за ануїтет', () => {
    const s = loanSchedule({ amount: 120000, annualRate: 12, months: 12, method: 'EQUAL_PRINCIPAL', start })
    expect(s.rows[0].principal).toBe(10000)
    expect(s.rows[0].interest).toBe(1200)
    expect(s.rows[0].payment).toBeGreaterThan(s.rows[11].payment)
    expect(s.totalInterest).toBeCloseTo(7800, 2)
  })

  it('усе в кінці: щомісяця лише відсотки, тіло — останнім платежем', () => {
    const s = loanSchedule({ amount: 100000, annualRate: 12, months: 3, method: 'BULLET', start })
    expect(s.rows.map((r) => r.payment)).toEqual([1000, 1000, 101000])
  })

  it('пільговий період: спершу лише відсотки', () => {
    const s = loanSchedule({ amount: 100000, annualRate: 12, months: 6, method: 'ANNUITY', graceMonths: 2, start })
    expect(s.rows[0].principal).toBe(0)
    expect(s.rows[1].principal).toBe(0)
    expect(s.rows[2].principal).toBeGreaterThan(0)
    expect(s.rows.at(-1)!.balance).toBe(0)
  })

  it('нульова ставка', () => {
    const s = loanSchedule({ amount: 6000, annualRate: 0, months: 6, method: 'ANNUITY', start })
    expect(s.totalInterest).toBe(0)
    expect(s.rows.every((r) => r.payment === 1000)).toBe(true)
  })
})

const item = (x: Partial<FinancingItemData>): FinancingItemData => ({
  kind: 'OTHER', name: 'X', amount: 0, date: start, rate: null, months: null, graceMonths: 0, method: null, upfront: null, share: null, ...x,
})

describe('generateOperations', () => {
  it('кредит створює лише відсотки', () => {
    const ops = generateOperations(item({ kind: 'LOAN', amount: 200000, rate: 15, months: 6, method: 'ANNUITY' }))
    expect(ops).toHaveLength(6)
    expect(ops.every((o) => o.category === 'interest')).toBe(true)
    expect(ops.reduce((s, o) => s + o.amount, 0)).toBeCloseTo(8840.57, 1)
  })

  it('оренда: депозит + щомісячні платежі з першого місяця', () => {
    const ops = generateOperations(item({ kind: 'RENT', amount: 20000, months: 3, upfront: 40000 }))
    expect(ops.map((o) => [o.category, o.amount, o.date.toISOString().slice(0, 10)])).toEqual([
      ['deposit', 40000, '2026-01-15'],
      ['rent', 20000, '2026-01-15'],
      ['rent', 20000, '2026-02-15'],
      ['rent', 20000, '2026-03-15'],
    ])
    expect(upfrontNeed(item({ kind: 'RENT', amount: 20000, months: 3, upfront: 40000 }))).toBe(60000)
  })

  it('лізинг: аванс + платежі; джерело — лише профінансована частина', () => {
    const l = item({ kind: 'LEASING', amount: 100000, upfront: 20000, rate: 0, months: 4 })
    const ops = generateOperations(l)
    expect(ops[0]).toMatchObject({ category: 'leasingAdvance', amount: 20000 })
    expect(ops.slice(1).map((o) => o.amount)).toEqual([20000, 20000, 20000, 20000])
    expect(sourceAmount(l)).toBe(80000)
    expect(upfrontNeed(l)).toBe(100000)
  })

  it('грант і власні кошти операцій не створюють', () => {
    expect(generateOperations(item({ kind: 'GRANT', amount: 50000 }))).toEqual([])
    expect(generateOperations(item({ kind: 'OWN_FUNDS', amount: 50000 }))).toEqual([])
  })
})
