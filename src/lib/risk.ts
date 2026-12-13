/**
 * Project risk analysis: what-if scenarios, NPV sensitivity analysis
 * and Monte Carlo simulation. Pure functions with no DB access.
 *
 * The base is the per-period flows (income, expenses, investments) already
 * aggregated by finance.ts. Changes are given as percentages of the base:
 *   income' = income · (1 + Δ_income / 100), etc.
 * The discount rate changes in percentage points (scenarios, Monte Carlo)
 * or relatively (sensitivity analysis, so all factors share the same ±Δ % scale).
 */

import {
  annualize,
  discountedPayback,
  irr,
  periodRateFromAnnual,
  PERIODS_PER_YEAR,
  type Periodicity,
} from './finance.ts'

export interface FlowSeries {
  income: number[]
  expense: number[]
  investment: number[]
  /** index of the period flows are discounted to (the project start); earlier ones are compounded forward */
  baseIndex?: number
  /**
   * Taxes and generated payroll per period for income × ki and expenses × ke (see taxScenario).
   * Without it `expense` is taken to already include the taxes, which then just scale with the expenses.
   */
  taxes?: (ki: number, ke: number) => number[]
}

/** Changes relative to the base: income/expense/investment in %, rate in percentage points */
export interface Adjustment {
  income: number
  expense: number
  investment: number
  rate: number
}

export interface Metrics {
  npv: number
  /** IRR, % per year */
  irr: number | null
  pi: number | null
  dppYears: number | null
  /** annual discount rate, % */
  rate: number
}

export const NO_CHANGE: Adjustment = { income: 0, expense: 0, investment: 0, rate: 0 }

const mult = (pct: number) => Math.max(0, 1 + pct / 100)

export function seriesFromPeriods(
  periods: { income: number; expense: number; investment: number }[],
  baseIndex = 0,
  taxes?: FlowSeries['taxes'],
): FlowSeries {
  return {
    income: periods.map((p) => p.income),
    expense: periods.map((p) => p.expense),
    investment: periods.map((p) => p.investment),
    baseIndex,
    taxes,
  }
}

/** Efficiency indicators for a modified set of flows */
export function evaluate(base: FlowSeries, annualRate: number, periodicity: Periodicity, adj: Adjustment = NO_CHANGE): Metrics {
  const rateAnnual = Math.max(-99, annualRate + adj.rate)
  const r = periodRateFromAnnual(rateAnnual, periodicity)
  const ki = mult(adj.income)
  const ke = mult(adj.expense)
  const kv = mult(adj.investment)

  const n = base.income.length
  const tax = base.taxes?.(ki, ke)
  const flows: number[] = new Array(n)
  const discounted: number[] = new Array(n)
  let pvOperating = 0
  let pvInvest = 0
  for (let t = 0; t < n; t++) {
    const df = 1 / Math.pow(1 + r, t - (base.baseIndex ?? 0))
    const op = base.income[t] * ki - base.expense[t] * ke - (tax?.[t] ?? 0)
    const inv = base.investment[t] * kv
    flows[t] = op - inv
    discounted[t] = flows[t] * df
    pvOperating += op * df
    pvInvest += inv * df
  }
  const irrPeriod = pvInvest > 0 ? irr(flows) : null
  const dpp = discountedPayback(discounted)
  return {
    npv: discounted.reduce((s, v) => s + v, 0),
    irr: irrPeriod === null ? null : annualize(irrPeriod, periodicity) * 100,
    pi: pvInvest > 0 ? pvOperating / pvInvest : null,
    dppYears: dpp === null ? null : dpp / PERIODS_PER_YEAR[periodicity],
    rate: rateAnnual,
  }
}

/** NPV only: the fast path for simulation (no IRR) */
function npvOnly(base: FlowSeries, annualRate: number, periodicity: Periodicity, ki: number, ke: number, kv: number): number {
  const r = periodRateFromAnnual(Math.max(-99, annualRate), periodicity)
  const tax = base.taxes?.(ki, ke)
  let sum = 0
  let df = Math.pow(1 + r, base.baseIndex ?? 0)
  for (let t = 0; t < base.income.length; t++) {
    sum += (base.income[t] * ki - base.expense[t] * ke - (tax?.[t] ?? 0) - base.investment[t] * kv) * df
    df /= 1 + r
  }
  return sum
}

// ---------------------------------------------------------------- sensitivity

export type Factor = 'income' | 'expense' | 'investment' | 'rate'
export const FACTORS: Factor[] = ['income', 'expense', 'investment', 'rate']

export interface SensitivityRow {
  factor: Factor
  /** NPV if the factor decreases by Δ % */
  npvLow: number
  /** NPV if the factor increases by Δ % */
  npvHigh: number
  /** range |npvHigh − npvLow|: the bar length on the tornado chart */
  swing: number
  /**
   * NPV elasticity: the % change in NPV per 1 % change in the factor.
   * null if the base NPV ≈ 0 (relative change is undefined).
   */
  elasticity: number | null
  /**
   * Critical factor change (in %) at which NPV becomes zero: the safety margin.
   * null if NPV doesn't depend on the factor or there is no break-even point.
   */
  critical: number | null
}

/**
 * One-factor sensitivity analysis: each factor changes by ±deltaPct %
 * while the rest stay at base. Sorted by range (most influential first).
 */
export function sensitivity(base: FlowSeries, annualRate: number, periodicity: Periodicity, deltaPct: number): SensitivityRow[] {
  const npv0 = evaluate(base, annualRate, periodicity).npv
  const npvAt = (factor: Exclude<Factor, 'rate'>, pct: number) => evaluate(base, annualRate, periodicity, { ...NO_CHANGE, [factor]: pct }).npv

  const rows = FACTORS.map((factor): SensitivityRow => {
    let npvLow: number
    let npvHigh: number
    let critical: number | null
    if (factor === 'rate') {
      // the rate changes relatively: R · (1 ± Δ)
      npvLow = evaluate(base, annualRate, periodicity, { ...NO_CHANGE, rate: (-annualRate * deltaPct) / 100 }).npv
      npvHigh = evaluate(base, annualRate, periodicity, { ...NO_CHANGE, rate: (annualRate * deltaPct) / 100 }).npv
      // NPV = 0 when the rate equals IRR
      const irrAnnual = evaluate(base, annualRate, periodicity).irr
      critical = irrAnnual === null || annualRate === 0 ? null : ((irrAnnual - annualRate) / annualRate) * 100
    } else {
      npvLow = npvAt(factor, -deltaPct)
      npvHigh = npvAt(factor, deltaPct)
      critical = breakEven((pct) => npvAt(factor, pct), npv0, npvHigh > npvLow)
    }
    const elasticity = Math.abs(npv0) < 1e-6 || deltaPct === 0 ? null : ((npvHigh - npvLow) / 2 / Math.abs(npv0)) * (100 / deltaPct)
    return { factor, npvLow, npvHigh, swing: Math.abs(npvHigh - npvLow), elasticity, critical }
  })
  return rows.sort((a, b) => b.swing - a.swing)
}

/**
 * Change of a factor (%) at which NPV reaches zero, or null if there is none.
 * NPV is monotonic in each factor but not linear once taxes are recomputed (profit tax only applies
 * to a profit), so the point is found by bisection. A factor cannot drop below −100 %.
 */
function breakEven(npvAt: (pct: number) => number, npv0: number, increasing: boolean): number | null {
  if (Math.abs(npv0) < 1e-6) return 0
  // the direction that moves NPV towards zero
  const down = (npv0 > 0) === increasing
  let lo = 0
  let hi = down ? -100 : 100
  if (!down) {
    while (Math.sign(npvAt(hi)) === Math.sign(npv0) && hi < 1e6) hi *= 2
  }
  if (Math.sign(npvAt(hi)) === Math.sign(npv0)) return null
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2
    if (Math.sign(npvAt(mid)) === Math.sign(npv0)) lo = mid
    else hi = mid
    if (Math.abs(hi - lo) < 1e-7) break
  }
  return (lo + hi) / 2
}

// ---------------------------------------------------------------- scenarios

export interface Scenario {
  key: string
  /** scenario probability, % */
  probability: number
  adj: Adjustment
}

export interface ScenarioResult {
  rows: { key: string; probability: number; metrics: Metrics }[]
  /** sum of entered probabilities, % */
  probabilitySum: number
  /** expected NPV (probabilities are normalized to 100 %) */
  expectedNpv: number | null
  /** NPV standard deviation: an absolute risk measure */
  stdDev: number | null
  /** coefficient of variation σ / |E[NPV]|: risk per unit of expected outcome */
  cv: number | null
}

export function scenarioAnalysis(base: FlowSeries, annualRate: number, periodicity: Periodicity, scenarios: Scenario[]): ScenarioResult {
  const rows = scenarios.map((s) => ({ key: s.key, probability: s.probability, metrics: evaluate(base, annualRate, periodicity, s.adj) }))
  const probabilitySum = scenarios.reduce((acc, s) => acc + Math.max(0, s.probability), 0)
  if (probabilitySum <= 0) return { rows, probabilitySum, expectedNpv: null, stdDev: null, cv: null }
  const w = rows.map((r) => Math.max(0, r.probability) / probabilitySum)
  const expectedNpv = rows.reduce((acc, r, i) => acc + w[i] * r.metrics.npv, 0)
  const variance = rows.reduce((acc, r, i) => acc + w[i] * (r.metrics.npv - expectedNpv) ** 2, 0)
  const stdDev = Math.sqrt(variance)
  return { rows, probabilitySum, expectedNpv, stdDev, cv: Math.abs(expectedNpv) < 1e-6 ? null : stdDev / Math.abs(expectedNpv) }
}

// ---------------------------------------------------------------- Monte Carlo

export interface MonteCarloParams {
  iterations: number
  /** standard deviations of the income, expense and investment multipliers, % */
  sdIncome: number
  sdExpense: number
  sdInvestment: number
  /** discount rate standard deviation, percentage points */
  sdRate: number
  seed: number
}

export interface HistogramBin {
  x0: number
  x1: number
  count: number
}

export interface MonteCarloResult {
  iterations: number
  mean: number
  stdDev: number
  min: number
  max: number
  p5: number
  p50: number
  p95: number
  /** probability of NPV > 0, % */
  probPositive: number
  /** Value at Risk (95 %): the loss not exceeded with 95 % probability (0 if the 5th percentile ≥ 0) */
  var95: number
  /** Conditional VaR: mean NPV over the worst 5 % of outcomes */
  cvar95: number
  histogram: HistogramBin[]
}

/** mulberry32 pseudo-random generator, reproducible by seed */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Standard normal distribution (Box–Muller transform) */
function normal(rand: () => number): () => number {
  let spare: number | null = null
  return () => {
    if (spare !== null) {
      const s = spare
      spare = null
      return s
    }
    let u = 0
    while (u === 0) u = rand()
    const v = rand()
    const m = Math.sqrt(-2 * Math.log(u))
    spare = m * Math.sin(2 * Math.PI * v)
    return m * Math.cos(2 * Math.PI * v)
  }
}

/** Quantile of a sorted array (linear interpolation) */
export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return NaN
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

/**
 * Histogram with edges at multiples of the bin width, so zero is always an edge
 * and each bin is entirely negative or entirely non-negative.
 */
export function histogram(sorted: number[], bins = 30): HistogramBin[] {
  if (sorted.length === 0) return []
  const min = sorted[0]
  const max = sorted[sorted.length - 1]
  if (max - min < 1e-9) return [{ x0: min, x1: max, count: sorted.length }]
  const width = (max - min) / bins
  const start = Math.floor(min / width) * width
  const count = Math.ceil((max - start) / width + 1e-9)
  const out: HistogramBin[] = Array.from({ length: count }, (_, i) => ({ x0: start + i * width, x1: start + (i + 1) * width, count: 0 }))
  for (const v of sorted) out[Math.min(count - 1, Math.floor((v - start) / width))].count++
  return out
}

/**
 * Simulation: in each iteration income, expenses, investments
 * (multipliers ~ N(1, σ), at least 0) and the rate (~ N(R, σ_R)) vary
 * randomly for the whole project and NPV is computed. The result is the NPV distribution.
 */
export function monteCarlo(base: FlowSeries, annualRate: number, periodicity: Periodicity, p: MonteCarloParams): MonteCarloResult {
  const n = Math.max(1, Math.floor(p.iterations))
  const z = normal(mulberry32(p.seed))
  const draw = (sdPct: number) => Math.max(0, 1 + (z() * sdPct) / 100)
  const values = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const ki = draw(p.sdIncome)
    const ke = draw(p.sdExpense)
    const kv = draw(p.sdInvestment)
    const rate = annualRate + z() * p.sdRate
    values[i] = npvOnly(base, rate, periodicity, ki, ke, kv)
  }
  const sorted = Array.from(values).sort((a, b) => a - b)
  const mean = sorted.reduce((s, v) => s + v, 0) / n
  const stdDev = Math.sqrt(sorted.reduce((s, v) => s + (v - mean) ** 2, 0) / n)
  const p5 = quantile(sorted, 0.05)
  const tail = sorted.slice(0, Math.max(1, Math.floor(n * 0.05)))
  return {
    iterations: n,
    mean,
    stdDev,
    min: sorted[0],
    max: sorted[n - 1],
    p5,
    p50: quantile(sorted, 0.5),
    p95: quantile(sorted, 0.95),
    probPositive: (sorted.filter((v) => v > 0).length / n) * 100,
    var95: Math.max(0, -p5),
    cvar95: tail.reduce((s, v) => s + v, 0) / tail.length,
    histogram: histogram(sorted),
  }
}
