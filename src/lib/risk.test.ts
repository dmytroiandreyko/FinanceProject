import { describe, expect, it } from 'vitest'
import { npv } from './finance'
import { evaluate, histogram, monteCarlo, mulberry32, quantile, scenarioAnalysis, sensitivity, type FlowSeries } from './risk'

// annual periods, 10 % rate: flows −1000, 500, 500, 500 → NPV = 243.43
const base: FlowSeries = {
  income: [0, 800, 800, 800],
  expense: [0, 300, 300, 300],
  investment: [1000, 0, 0, 0],
}

describe('evaluate', () => {
  it('без змін збігається з класичним NPV', () => {
    const m = evaluate(base, 10, 'YEAR')
    expect(m.npv).toBeCloseTo(243.426, 2)
    expect(m.irr).toBeCloseTo(23.38, 1)
    expect(m.pi).toBeCloseTo(1.2434, 3)
  })
  it('застосовує зміни у відсотках і процентних пунктах', () => {
    const m = evaluate(base, 10, 'YEAR', { income: -10, expense: 0, investment: 20, rate: 2 })
    expect(m.npv).toBeCloseTo(npv(0.12, [-1200, 420, 420, 420]), 6)
    expect(m.rate).toBe(12)
  })
})

describe('sensitivity', () => {
  const rows = sensitivity(base, 10, 'YEAR', 20)
  const by = (f: string) => rows.find((r) => r.factor === f)!

  it('сортує чинники за розмахом', () => {
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].swing).toBeGreaterThanOrEqual(rows[i].swing)
    expect(rows[0].factor).toBe('income')
  })
  it('рахує NPV за ±Δ для лінійних чинників', () => {
    expect(by('investment').npvHigh).toBeCloseTo(243.426 - 200, 2)
    expect(by('investment').npvLow).toBeCloseTo(243.426 + 200, 2)
  })
  it('критична зміна дає NPV = 0', () => {
    for (const f of ['income', 'expense', 'investment'] as const) {
      const c = by(f).critical!
      const adj = { income: 0, expense: 0, investment: 0, rate: 0, [f]: c }
      expect(evaluate(base, 10, 'YEAR', adj).npv).toBeCloseTo(0, 4)
    }
  })
  it('критична ставка дорівнює IRR', () => {
    const c = by('rate').critical!
    expect(10 * (1 + c / 100)).toBeCloseTo(23.38, 1)
  })
})

describe('scenarioAnalysis', () => {
  it('рахує очікуваний NPV і σ з нормованими ймовірностями', () => {
    const res = scenarioAnalysis(base, 10, 'YEAR', [
      { key: 'a', probability: 1, adj: { income: -100, expense: -100, investment: 0, rate: 0 } }, // NPV = −1000
      { key: 'b', probability: 1, adj: { income: 0, expense: 0, investment: 0, rate: 0 } },
    ])
    expect(res.probabilitySum).toBe(2)
    expect(res.expectedNpv).toBeCloseTo((-1000 + 243.426) / 2, 2)
    expect(res.stdDev).toBeCloseTo((1000 + 243.426) / 2, 2)
  })
  it('без ймовірностей не рахує сподівання', () => {
    expect(scenarioAnalysis(base, 10, 'YEAR', [{ key: 'a', probability: 0, adj: { income: 0, expense: 0, investment: 0, rate: 0 } }]).expectedNpv).toBeNull()
  })
})

describe('monteCarlo', () => {
  const params = { iterations: 5000, sdIncome: 15, sdExpense: 10, sdInvestment: 10, sdRate: 2, seed: 42 }

  it('відтворюваний за seed', () => {
    expect(monteCarlo(base, 10, 'YEAR', params)).toEqual(monteCarlo(base, 10, 'YEAR', params))
  })
  it('за нульової невизначеності дає детермінований NPV', () => {
    const r = monteCarlo(base, 10, 'YEAR', { ...params, sdIncome: 0, sdExpense: 0, sdInvestment: 0, sdRate: 0 })
    expect(r.stdDev).toBeCloseTo(0, 6)
    expect(r.mean).toBeCloseTo(243.426, 2)
    expect(r.probPositive).toBe(100)
    expect(r.var95).toBe(0)
  })
  it('статистики узгоджені між собою', () => {
    const r = monteCarlo(base, 10, 'YEAR', params)
    expect(r.mean).toBeGreaterThan(150)
    expect(r.mean).toBeLessThan(330)
    expect(r.p5).toBeLessThan(r.p50)
    expect(r.p50).toBeLessThan(r.p95)
    expect(r.cvar95).toBeLessThanOrEqual(r.p5)
    expect(r.probPositive).toBeGreaterThan(50)
    expect(r.histogram.reduce((s, b) => s + b.count, 0)).toBe(params.iterations)
  })
})

describe('допоміжні', () => {
  it('mulberry32 дає числа в [0; 1)', () => {
    const rand = mulberry32(1)
    for (let i = 0; i < 1000; i++) {
      const x = rand()
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
  })
  it('quantile інтерполює', () => {
    expect(quantile([0, 10], 0.25)).toBe(2.5)
  })
  it('гістограма має нуль серед меж', () => {
    const h = histogram([-35, -10, 3, 20, 41], 7)
    expect(h.some((b) => Math.abs(b.x0) < 1e-9)).toBe(true)
    expect(h.every((b) => b.x1 <= 0 || b.x0 >= -1e-9)).toBe(true)
  })
})

describe('податки в сценаріях', () => {
  // turnover tax of 10 % of income, recomputed for each scenario
  const taxed: FlowSeries = { ...base, taxes: (ki) => base.income.map((x) => 0.1 * x * ki) }
  it('податок рахується від зміненого доходу, а не масштабується з витратами', () => {
    const m = evaluate(taxed, 10, 'YEAR', { income: 20, expense: 0, investment: 0, rate: 0 })
    // income 960, tax 96, expenses 300 → 564 a year
    expect(m.npv).toBeCloseTo(npv(0.1, [-1000, 564, 564, 564]), 6)
    const e = evaluate(taxed, 10, 'YEAR', { income: 0, expense: 10, investment: 0, rate: 0 })
    // tax stays 80, expenses 330 → 390 a year
    expect(e.npv).toBeCloseTo(npv(0.1, [-1000, 390, 390, 390]), 6)
  })
  it('критична зміна з податками теж дає NPV = 0', () => {
    const rows = sensitivity(taxed, 10, 'YEAR', 20)
    for (const f of ['income', 'expense', 'investment'] as const) {
      const c = rows.find((r) => r.factor === f)!.critical!
      expect(evaluate(taxed, 10, 'YEAR', { income: 0, expense: 0, investment: 0, rate: 0, [f]: c }).npv).toBeCloseTo(0, 3)
    }
  })
})
