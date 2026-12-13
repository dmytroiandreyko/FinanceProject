import { describe, expect, it } from 'vitest'
import { computeTaxes, netSalary, staffEsv, taxScenario, type TaxInput, type TaxScenarioInput } from './taxes.ts'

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

describe('project currency', () => {
  it('фіксовані податки в гривнях перераховуються у валюту проєкту', () => {
    const op = [{ date: d('2026-03-10'), type: 'INCOME' as const, amount: 1000 }]
    const uah = computeTaxes(base({ regime: 'FOP2', operations: op }))
    const usd = computeTaxes(base({ regime: 'FOP2', operations: op, uahPerUnit: 40 }))
    expect(sum(usd, 'ESV_SELF')).toBeCloseTo(sum(uah, 'ESV_SELF') / 40, 1)
    expect(sum(usd, 'SINGLE')).toBeCloseTo(sum(uah, 'SINGLE') / 40, 1)
  })
  it('відсоткові податки від доходу не змінюються', () => {
    const op = [{ date: d('2026-03-10'), type: 'INCOME' as const, amount: 1000 }]
    const usd = computeTaxes(base({ regime: 'FOP3', operations: op, uahPerUnit: 40 }))
    expect(sum(usd, 'SINGLE')).toBe(50)
  })
  it('ЄСВ за працівника рахується від мінімалки в гривнях', () => {
    // salary 500 USD = 20 000 UAH > minimum wage, so it is 22 % of the salary
    expect(staffEsv(500, 2026, 40)).toBe(110)
    // salary 100 USD = 4 000 UAH < 8 647 UAH: the minimum applies, 0.22 × 8 647 / 40
    expect(staffEsv(100, 2026, 40)).toBeCloseTo(47.56, 2)
  })
})

describe('taxScenario', () => {
  const input = (over: Partial<TaxScenarioInput>): TaxScenarioInput => ({
    regime: 'FOP3',
    start: '2026-01-01',
    income: [100000, 100000, 100000],
    expense: [60000, 60000, 60000],
    employees: [],
    payrollInOps: false,
    uahPerUnit: 1,
    salaryIndex: [1, 1, 1],
    ...over,
  })
  const total = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x, 0) * 100) / 100

  it('без змін дає ті самі податки, що й computeTaxes', () => {
    const lines = computeTaxes(
      base({
        regime: 'FOP3',
        operations: [0, 1, 2].flatMap((m) => [
          { date: new Date(Date.UTC(2026, m, 10)), type: 'INCOME' as const, amount: 100000 },
          { date: new Date(Date.UTC(2026, m, 20)), type: 'EXPENSE' as const, amount: 60000 },
        ]),
      }),
    )
    expect(total(taxScenario(input({}))(1, 1))).toBe(Math.round(lines.reduce((s, l) => s + l.amount, 0) * 100) / 100)
  })
  it('ФОП 3: податок росте з доходом, а від витрат не залежить', () => {
    const tax = taxScenario(input({}))
    const esv = 0.22 * 8647 * 3
    expect(total(tax(1.2, 1)) - esv).toBeCloseTo((total(tax(1, 1)) - esv) * 1.2, 1)
    expect(total(tax(1, 1.5))).toBe(total(tax(1, 1)))
  })
  it('ТОВ: податок на прибуток падає, коли зростають витрати', () => {
    const tax = taxScenario(input({ regime: 'COMPANY' }))
    expect(total(tax(1, 1))).toBeCloseTo(0.18 * 120000, 1)
    expect(total(tax(1, 1.5))).toBeCloseTo(0.18 * 30000, 1)
    // a loss pays no profit tax
    expect(total(tax(0.5, 1))).toBe(0)
  })
  it('ФОП 1–2: фіксовані податки не змінюються', () => {
    const tax = taxScenario(input({ regime: 'FOP2' }))
    expect(total(tax(0.5, 2))).toBe(total(tax(1, 1)))
  })
  it('зарплати й ЄСВ за працівників рухаються разом із витратами', () => {
    const tax = taxScenario(input({ regime: 'NONE', employees: [{ count: 1, salary: 20000, startDate: '2026-01-01', endDate: null }] }))
    expect(total(tax(1, 1))).toBeCloseTo(3 * (20000 + 4400), 1)
    expect(total(tax(1, 1.1))).toBeCloseTo(3 * (22000 + 4840), 1)
  })
})
