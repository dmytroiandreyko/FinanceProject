import { describe, expect, it } from 'vitest'
import {
  analyze,
  annualize,
  discountedPayback,
  inflationFactor,
  inflationSummary,
  irr,
  monthlyRate,
  npv,
  periodIndex,
  periodLabel,
  periodRateFromAnnual,
  realRate,
  type FlowItem,
} from './finance'

const d = (s: string) => new Date(s + 'T00:00:00Z')

describe('npv', () => {
  it('рахує класичний приклад', () => {
    // -1000 + 500/1.1 + 500/1.21 + 500/1.331 = 243.43
    expect(npv(0.1, [-1000, 500, 500, 500])).toBeCloseTo(243.426, 2)
  })
  it('за нульової ставки = сума потоків', () => {
    expect(npv(0, [-100, 30, 30, 50])).toBe(10)
  })
})

describe('irr', () => {
  it('знаходить ставку, за якої NPV = 0', () => {
    const flows = [-1000, 500, 500, 500]
    const r = irr(flows)!
    expect(r).toBeCloseTo(0.2338, 3)
    expect(npv(r, flows)).toBeCloseTo(0, 6)
  })
  it('повертає null без зміни знака', () => {
    expect(irr([100, 200])).toBeNull()
    expect(irr([-100, -200])).toBeNull()
  })
  it('працює для збиткового проєкту (від’ємна IRR)', () => {
    const r = irr([-1000, 300, 300, 300])!
    expect(r).toBeLessThan(0)
    expect(npv(r, [-1000, 300, 300, 300])).toBeCloseTo(0, 6)
  })
})

describe('ставки', () => {
  it('річна → місячна → річна', () => {
    const m = periodRateFromAnnual(12, 'MONTH')
    expect(annualize(m, 'MONTH')).toBeCloseTo(0.12, 10)
  })
})

describe('discountedPayback', () => {
  it('інтерполює всередині періоду', () => {
    // cumulative: -1000, -500, 0 → payback exactly at the end of period 2
    expect(discountedPayback([-1000, 500, 500])).toBe(2)
    // -1000, -400, +200 → 1 + 400/600
    expect(discountedPayback([-1000, 600, 600])).toBeCloseTo(1 + 400 / 600, 10)
  })
  it('null, якщо не окупається', () => {
    expect(discountedPayback([-1000, 100, 100])).toBeNull()
  })
})

describe('periodIndex', () => {
  it('групує за кварталами від дати старту', () => {
    const start = d('2025-01-01')
    expect(periodIndex(start, d('2025-03-31'), 'QUARTER')).toBe(0)
    expect(periodIndex(start, d('2025-04-01'), 'QUARTER')).toBe(1)
    expect(periodIndex(start, d('2024-12-01'), 'MONTH')).toBe(0)
  })
})

describe('analyze', () => {
  const items: FlowItem[] = [
    { date: d('2025-01-10'), type: 'INVESTMENT', amount: 1000 },
    { date: d('2026-01-10'), type: 'INCOME', amount: 800 },
    { date: d('2026-02-10'), type: 'EXPENSE', amount: 300 },
    { date: d('2027-01-10'), type: 'INCOME', amount: 700 },
    { date: d('2028-01-10'), type: 'INCOME', amount: 500 },
  ]
  const res = analyze(items, { start: d('2025-01-01'), periodicity: 'YEAR', annualDiscountRate: 10 })

  it('агрегує суми', () => {
    expect(res.totalIncome).toBe(2000)
    expect(res.totalExpense).toBe(300)
    expect(res.totalInvestment).toBe(1000)
    expect(res.profit).toBe(1700)
    expect(res.periods.map((p) => p.net)).toEqual([-1000, 500, 700, 500])
  })
  it('рахує показники ефективності', () => {
    // every flow is discounted by its own month: the February expense one month more than the January income
    const pvOps = 800 / 1.1 - 300 / Math.pow(1.1, 13 / 12) + 700 / 1.21 + 500 / 1.331
    expect(res.npv).toBeCloseTo(-1000 + pvOps, 1)
    expect(res.pi).toBeCloseTo(pvOps / 1000, 2)
    expect(res.roi).toBe(70)
    expect(res.salesMargin).toBe(85)
    expect(res.irr).not.toBeNull()
    expect(res.dppYears).not.toBeNull()
    expect(res.dppYears!).toBeGreaterThan(1)
    expect(res.dppYears!).toBeLessThan(3)
  })
})

describe('grouping', () => {
  it('NPV, IRR, PI і DPP не залежать від того, по місяцях, кварталах чи роках показано таблицю', () => {
    const items: FlowItem[] = [
      { date: d('2025-01-05'), type: 'INVESTMENT', amount: 900 },
      ...Array.from({ length: 24 }, (_, m): FlowItem => ({ date: new Date(Date.UTC(2025, m, 15)), type: 'INCOME', amount: 100 })),
      ...Array.from({ length: 24 }, (_, m): FlowItem => ({ date: new Date(Date.UTC(2025, m, 20)), type: 'EXPENSE', amount: 40 })),
    ]
    const run = (periodicity: 'MONTH' | 'QUARTER' | 'YEAR') =>
      analyze(items, { start: d('2025-03-01'), periodicity, annualDiscountRate: 15, valuationDate: d('2025-03-01') })
    const [m, q, y] = [run('MONTH'), run('QUARTER'), run('YEAR')]
    for (const r of [q, y]) {
      expect(r.npv).toBe(m.npv)
      expect(r.irr).toBe(m.irr)
      expect(r.pi).toBe(m.pi)
      expect(r.dppYears).toBe(m.dppYears)
      // the table rows add up to the same discounted total
      expect(r.periods[r.periods.length - 1].cumulativeDiscounted).toBeCloseTo(m.npv, 1)
    }
    expect(q.periods.map((p) => p.label)[0]).toBe('1 квартал 2025')
    expect(y.periods.map((p) => p.label)).toEqual(['2025', '2026'])
  })
})

describe('inflation (Fisher)', () => {
  it('real rate from nominal rate and inflation', () => {
    // (1.155 / 1.10) − 1 = 5 %
    expect(realRate(15.5, 10)).toBeCloseTo(5, 10)
    expect(realRate(10, 0)).toBeCloseTo(10, 10)
  })

  it('price growth factor by months since the start', () => {
    const start = new Date(Date.UTC(2026, 0, 1))
    expect(inflationFactor(start, new Date(Date.UTC(2026, 0, 20)), 12)).toBe(1)
    expect(inflationFactor(start, new Date(Date.UTC(2027, 0, 5)), 12)).toBeCloseTo(1.12, 10)
    expect(inflationFactor(start, new Date(Date.UTC(2025, 5, 1)), 12)).toBe(1)
  })

  it('deflated result and real IRR; NPV is the same in real terms', () => {
    const start = new Date(Date.UTC(2026, 0, 1))
    const items: FlowItem[] = [
      { date: start, type: 'INVESTMENT', amount: 1000 },
      { date: new Date(Date.UTC(2027, 0, 1)), type: 'INCOME', amount: 1210 },
    ]
    const s = analyze(items, { start, periodicity: 'YEAR', annualDiscountRate: 10 })
    const i = inflationSummary(s, { rate: 10, indexed: false, annualDiscountRate: 10, periodicity: 'YEAR' })
    expect(i.realDiscountRate).toBe(0)
    expect(i.realNetResult).toBeCloseTo(100, 2) // −1000 + 1210 / 1.1
    expect(s.irr).toBeCloseTo(21, 1)
    expect(i.realIrr).toBeCloseTo(10, 1)
    // real NPV at the real rate (0 %) equals the nominal NPV
    expect(i.realNetResult).toBeCloseTo(s.npv, 1)
  })
})

describe('calendar periods', () => {
  const start = d('2025-05-15')
  it('кварталі й роки відповідають календарю, а не даті старту', () => {
    expect(periodLabel(start, 0, 'QUARTER')).toBe('2 квартал 2025')
    expect(periodIndex(start, d('2025-06-30'), 'QUARTER')).toBe(0)
    // July is Q3, not the same "quarter" as May
    expect(periodIndex(start, d('2025-07-01'), 'QUARTER')).toBe(1)
    expect(periodLabel(start, 1, 'QUARTER')).toBe('3 квартал 2025')
    expect(periodIndex(start, d('2025-12-31'), 'YEAR')).toBe(0)
    expect(periodIndex(start, d('2026-02-01'), 'YEAR')).toBe(1)
    expect(periodLabel(start, 1, 'YEAR')).toBe('2026')
  })
})

describe('valuationDate', () => {
  const items: FlowItem[] = [
    { date: d('2025-01-10'), type: 'INVESTMENT', amount: 1000 },
    { date: d('2025-02-10'), type: 'INCOME', amount: 600 },
    { date: d('2025-03-10'), type: 'INCOME', amount: 600 },
  ]
  const opts = { periodicity: 'MONTH' as const, annualDiscountRate: 12, valuationDate: d('2025-01-01') }
  it('рання операція не зсуває дисконтування решти', () => {
    const before = analyze(items, { ...opts, start: d('2025-01-01') })
    const early: FlowItem = { date: d('2024-11-05'), type: 'EXPENSE', amount: 100 }
    const after = analyze([early, ...items], { ...opts, start: d('2024-11-01') })
    expect(after.baseIndex).toBe(2)
    expect(after.periods[2].discountFactor).toBe(1)
    // the early expense is compounded forward two months; everything else is valued exactly as before
    const pr = periodRateFromAnnual(12, 'MONTH')
    expect(after.npv).toBeCloseTo(before.npv - 100 * Math.pow(1 + pr, 2), 1)
  })
})

describe('monthlyRate', () => {
  it('переводить річну ставку в еквівалентну місячну', () => {
    expect(monthlyRate(670.39)).toBeCloseTo(18.55, 2)
    expect(monthlyRate(12)).toBeCloseTo(0.9489, 3)
  })
})
