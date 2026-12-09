import { describe, expect, it } from 'vitest'
import { computeTaxes, netSalary, staffEsv, type TaxInput } from './taxes.ts'

const d = (s: string) => new Date(s + 'T00:00:00Z')
const base = (over: Partial<TaxInput>): TaxInput => ({
  regime: 'NONE',
  start: d('2026-01-01'),
  operations: [],
  employees: [],
  payrollInOps: false,
  ...over,
})
const sum = (lines: ReturnType<typeof computeTaxes>, kind: string) =>
  Math.round(lines.filter((l) => l.kind === kind).reduce((s, l) => s + l.amount, 0) * 100) / 100

describe('computeTaxes', () => {
  it('returns nothing without a regime and staff', () => {
    expect(computeTaxes(base({ operations: [{ date: d('2026-01-10'), type: 'INCOME', amount: 1000 }] }))).toEqual([])
  })

  it('FOP group 2 pays fixed amounts every month of the horizon (2026 bases)', () => {
    const lines = computeTaxes(base({ regime: 'FOP2', operations: [{ date: d('2026-03-10'), type: 'INCOME', amount: 50000 }] }))
    // January…March
    expect(sum(lines, 'SINGLE')).toBeCloseTo(3 * 1729.4, 2)
    expect(sum(lines, 'MILITARY')).toBeCloseTo(3 * 864.7, 2)
    expect(sum(lines, 'ESV_SELF')).toBeCloseTo(3 * 1902.34, 2)
  })

  it('FOP group 3 pays 5 % + 1 % of each month income', () => {
    const lines = computeTaxes(
      base({
        regime: 'FOP3',
        operations: [
          { date: d('2026-01-05'), type: 'INCOME', amount: 100000 },
          { date: d('2026-02-05'), type: 'INCOME', amount: 200000 },
        ],
      }),
    )
    expect(sum(lines, 'SINGLE')).toBe(15000)
    expect(sum(lines, 'MILITARY')).toBe(3000)
  })

  it('company profit tax uses year-to-date profit, so a loss offsets later profit', () => {
    const lines = computeTaxes(
      base({
        regime: 'COMPANY',
        operations: [
          { date: d('2026-01-05'), type: 'EXPENSE', amount: 100000 },
          { date: d('2026-02-05'), type: 'INCOME', amount: 300000 },
        ],
      }),
    )
    expect(sum(lines, 'PROFIT_TAX')).toBe(0.18 * 200000)
  })

  it('employees: gross salary + 22 % employer ЄСВ, at least on the minimum wage', () => {
    const lines = computeTaxes(
      base({
        employees: [{ role: 'Barista', count: 2, salary: 20000, startDate: d('2026-01-01'), endDate: d('2026-02-28') }],
      }),
    )
    expect(sum(lines, 'SALARY')).toBe(2 * 2 * 20000)
    expect(sum(lines, 'ESV_STAFF')).toBe(2 * 2 * 4400)
    expect(staffEsv(5000, 2026)).toBe(1902.34)
    expect(netSalary(20000)).toBe(15400)
  })

  it('payrollInOps adds only the employer ЄСВ', () => {
    const lines = computeTaxes(
      base({ payrollInOps: true, employees: [{ role: 'Cook', count: 1, salary: 30000, startDate: d('2026-01-01'), endDate: d('2026-01-31') }] }),
    )
    expect(sum(lines, 'SALARY')).toBe(0)
    expect(sum(lines, 'ESV_STAFF')).toBe(6600)
  })
})
