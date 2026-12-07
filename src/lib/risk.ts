/**
 * Аналіз ризиків проєкту: сценарії «що, якщо», аналіз чутливості NPV
 * та імітаційне моделювання Монте-Карло. Чисті функції без доступу до БД.
 *
 * Базою слугують потоки за періодами (доходи, витрати, інвестиції), уже
 * агреговані модулем finance.ts. Зміни задаються у відсотках до бази:
 *   income' = income · (1 + Δ_income / 100) і т. д.
 * Ставка дисконтування змінюється в процентних пунктах (сценарії, Монте-Карло)
 * або відносно (аналіз чутливості, щоб усі чинники мали однакову шкалу ±Δ %).
 */

import {
  annualize,
  discountedPayback,
  irr,
  npv,
  periodRateFromAnnual,
  PERIODS_PER_YEAR,
  type Periodicity,
} from './finance.ts'

export interface FlowSeries {
  income: number[]
  expense: number[]
  investment: number[]
}

/** Зміни відносно бази: income/expense/investment — у %, rate — у процентних пунктах */
export interface Adjustment {
  income: number
  expense: number
  investment: number
  rate: number
}

export interface Metrics {
  npv: number
  /** IRR, % річних */
  irr: number | null
  pi: number | null
  dppYears: number | null
  /** річна ставка дисконтування, % */
  rate: number
}

export const NO_CHANGE: Adjustment = { income: 0, expense: 0, investment: 0, rate: 0 }

const mult = (pct: number) => Math.max(0, 1 + pct / 100)

export function seriesFromPeriods(periods: { income: number; expense: number; investment: number }[]): FlowSeries {
  return {
    income: periods.map((p) => p.income),
    expense: periods.map((p) => p.expense),
    investment: periods.map((p) => p.investment),
  }
}

/** Показники ефективності для зміненого набору потоків */
export function evaluate(base: FlowSeries, annualRate: number, periodicity: Periodicity, adj: Adjustment = NO_CHANGE): Metrics {
  const rateAnnual = Math.max(-99, annualRate + adj.rate)
  const r = periodRateFromAnnual(rateAnnual, periodicity)
  const ki = mult(adj.income)
  const ke = mult(adj.expense)
  const kv = mult(adj.investment)

  const n = base.income.length
  const flows: number[] = new Array(n)
  const discounted: number[] = new Array(n)
  let pvOperating = 0
  let pvInvest = 0
  for (let t = 0; t < n; t++) {
    const df = 1 / Math.pow(1 + r, t)
    const op = base.income[t] * ki - base.expense[t] * ke
    const inv = base.investment[t] * kv
    flows[t] = op - inv
    discounted[t] = flows[t] * df
    pvOperating += op * df
    pvInvest += inv * df
  }
  const irrPeriod = pvInvest > 0 ? irr(flows) : null
  const dpp = discountedPayback(discounted)
  return {
    npv: npv(r, flows),
    irr: irrPeriod === null ? null : annualize(irrPeriod, periodicity) * 100,
    pi: pvInvest > 0 ? pvOperating / pvInvest : null,
    dppYears: dpp === null ? null : dpp / PERIODS_PER_YEAR[periodicity],
    rate: rateAnnual,
  }
}

/** Лише NPV — швидкий шлях для моделювання (без IRR) */
function npvOnly(base: FlowSeries, annualRate: number, periodicity: Periodicity, ki: number, ke: number, kv: number): number {
  const r = periodRateFromAnnual(Math.max(-99, annualRate), periodicity)
  let sum = 0
  let df = 1
  for (let t = 0; t < base.income.length; t++) {
    sum += (base.income[t] * ki - base.expense[t] * ke - base.investment[t] * kv) * df
    df /= 1 + r
  }
  return sum
}

/** Приведена вартість кожної складової потоку за базової ставки */
function presentValues(base: FlowSeries, annualRate: number, periodicity: Periodicity) {
  const r = periodRateFromAnnual(annualRate, periodicity)
  let income = 0
  let expense = 0
  let investment = 0
  for (let t = 0; t < base.income.length; t++) {
    const df = 1 / Math.pow(1 + r, t)
    income += base.income[t] * df
    expense += base.expense[t] * df
    investment += base.investment[t] * df
  }
  return { income, expense, investment }
}

// ---------------------------------------------------------------- чутливість

export type Factor = 'income' | 'expense' | 'investment' | 'rate'
export const FACTORS: Factor[] = ['income', 'expense', 'investment', 'rate']

export interface SensitivityRow {
  factor: Factor
  /** NPV, якщо чинник зменшився на Δ % */
  npvLow: number
  /** NPV, якщо чинник збільшився на Δ % */
  npvHigh: number
  /** розмах |npvHigh − npvLow| — довжина смуги на tornado-діаграмі */
  swing: number
  /**
   * Еластичність NPV: на скільки % змінюється NPV при зміні чинника на 1 %.
   * null, якщо базовий NPV ≈ 0 (відносна зміна не визначена).
   */
  elasticity: number | null
  /**
   * Критична зміна чинника (у %), за якої NPV стає рівним нулю — «запас міцності».
   * null, якщо NPV від чинника не залежить або точки беззбитковості не існує.
   */
  critical: number | null
}

/**
 * Однофакторний аналіз чутливості: кожен чинник змінюється на ±deltaPct %,
 * решта лишаються базовими. Результат відсортовано за розмахом (найвпливовіший — першим).
 */
export function sensitivity(base: FlowSeries, annualRate: number, periodicity: Periodicity, deltaPct: number): SensitivityRow[] {
  const npv0 = evaluate(base, annualRate, periodicity).npv
  const pv = presentValues(base, annualRate, periodicity)
  // NPV лінійний за доходами, витратами та інвестиціями: dNPV/dk = ±PV складової
  const slope: Record<Exclude<Factor, 'rate'>, number> = { income: pv.income, expense: -pv.expense, investment: -pv.investment }

  const rows = FACTORS.map((factor): SensitivityRow => {
    let npvLow: number
    let npvHigh: number
    let critical: number | null
    if (factor === 'rate') {
      // ставка змінюється відносно: R · (1 ± Δ)
      npvLow = evaluate(base, annualRate, periodicity, { ...NO_CHANGE, rate: (-annualRate * deltaPct) / 100 }).npv
      npvHigh = evaluate(base, annualRate, periodicity, { ...NO_CHANGE, rate: (annualRate * deltaPct) / 100 }).npv
      // NPV = 0, коли ставка дорівнює IRR
      const irrAnnual = evaluate(base, annualRate, periodicity).irr
      critical = irrAnnual === null || annualRate === 0 ? null : ((irrAnnual - annualRate) / annualRate) * 100
    } else {
      const s = slope[factor]
      npvLow = npv0 - (s * deltaPct) / 100
      npvHigh = npv0 + (s * deltaPct) / 100
      const x = Math.abs(s) < 1e-9 ? null : (-npv0 / s) * 100
      // чинник не може стати від'ємним: зменшення понад 100 % неможливе
      critical = x === null || x < -100 ? null : x
    }
    const elasticity = Math.abs(npv0) < 1e-6 || deltaPct === 0 ? null : ((npvHigh - npvLow) / 2 / Math.abs(npv0)) * (100 / deltaPct)
    return { factor, npvLow, npvHigh, swing: Math.abs(npvHigh - npvLow), elasticity, critical }
  })
  return rows.sort((a, b) => b.swing - a.swing)
}

// ---------------------------------------------------------------- сценарії

export interface Scenario {
  key: string
  /** ймовірність сценарію, % */
  probability: number
  adj: Adjustment
}

export interface ScenarioResult {
  rows: { key: string; probability: number; metrics: Metrics }[]
  /** сума введених ймовірностей, % */
  probabilitySum: number
  /** математичне сподівання NPV (ймовірності нормуються до 100 %) */
  expectedNpv: number | null
  /** стандартне відхилення NPV — абсолютна міра ризику */
  stdDev: number | null
  /** коефіцієнт варіації σ / |E[NPV]| — ризик на одиницю очікуваного результату */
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

// ---------------------------------------------------------------- Монте-Карло

export interface MonteCarloParams {
  iterations: number
  /** стандартні відхилення множників доходів, витрат та інвестицій, % */
  sdIncome: number
  sdExpense: number
  sdInvestment: number
  /** стандартне відхилення ставки дисконтування, процентні пункти */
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
  /** ймовірність NPV > 0, % */
  probPositive: number
  /** Value at Risk (95 %) — збиток, який не буде перевищено з імовірністю 95 % (0, якщо 5-й перцентиль ≥ 0) */
  var95: number
  /** Conditional VaR — середній NPV у найгірших 5 % випадків */
  cvar95: number
  histogram: HistogramBin[]
}

/** Генератор псевдовипадкових чисел mulberry32 — відтворюваний за seed */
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

/** Стандартний нормальний розподіл (перетворення Бокса — Мюллера) */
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

/** Квантиль відсортованого масиву (лінійна інтерполяція) */
export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return NaN
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

/**
 * Гістограма з межами, кратними ширині кошика, — тож нуль завжди є межею
 * і кожен кошик цілком від'ємний або цілком невід'ємний.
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
 * Імітаційне моделювання: у кожній ітерації доходи, витрати, інвестиції
 * (множники ~ N(1, σ), не менше 0) та ставка (~ N(R, σ_R)) змінюються
 * випадково для всього проєкту; рахується NPV. Результат — розподіл NPV.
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
