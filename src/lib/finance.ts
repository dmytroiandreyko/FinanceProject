/**
 * Finance module: cash flow aggregation and investment efficiency
 * indicators. Pure functions with no DB access, so they are easy to test.
 *
 * Notation:
 *   CF_t  — net cash flow of period t (income − expenses − investments)
 *   r     — discount rate per period
 *   t = 0 — the project start period
 */

export type OperationKind = 'INCOME' | 'EXPENSE' | 'INVESTMENT'
export type Periodicity = 'MONTH' | 'QUARTER' | 'YEAR'

export interface FlowItem {
  date: Date
  type: OperationKind
  /** amount in the project currency, always positive */
  amount: number
}

export interface PeriodRow {
  index: number
  label: string
  income: number
  expense: number
  investment: number
  /** income − expenses − investments */
  net: number
  discountFactor: number
  discounted: number
  cumulative: number
  cumulativeDiscounted: number
}

export interface FinancialSummary {
  totalIncome: number
  totalExpense: number
  totalInvestment: number
  /** operating profit: income − expenses */
  profit: number
  /** net result including investments */
  netResult: number
  /** return on sales, % (profit / income) */
  salesMargin: number | null
  /** return on costs, % (profit / expenses) */
  costProfitability: number | null
  npv: number
  /** IRR, % per year */
  irr: number | null
  pi: number | null
  /** discounted payback period, in periods */
  dppPeriods: number | null
  /** discounted payback period, in years */
  dppYears: number | null
  roi: number | null
  periodRate: number
  periods: PeriodRow[]
}

export const PERIODS_PER_YEAR: Record<Periodicity, number> = {
  MONTH: 12,
  QUARTER: 4,
  YEAR: 1,
}

const MONTHS_PER_PERIOD: Record<Periodicity, number> = {
  MONTH: 1,
  QUARTER: 3,
  YEAR: 12,
}

const round2 = (x: number) => Math.round(x * 100) / 100

/** Annual rate (%) → per-period rate (fraction), compounded */
export function periodRateFromAnnual(annualPercent: number, periodicity: Periodicity): number {
  return Math.pow(1 + annualPercent / 100, 1 / PERIODS_PER_YEAR[periodicity]) - 1
}

/** Fisher equation: real rate (%) from a nominal rate and inflation, both % per year */
export function realRate(nominalPercent: number, inflationPercent: number): number {
  return ((1 + nominalPercent / 100) / (1 + inflationPercent / 100) - 1) * 100
}

/** Price growth since the start date at an annual inflation rate: (1 + i)^(months / 12) */
export function inflationFactor(start: Date, date: Date, annualPercent: number): number {
  const months = (date.getUTCFullYear() - start.getUTCFullYear()) * 12 + date.getUTCMonth() - start.getUTCMonth()
  return Math.pow(1 + annualPercent / 100, Math.max(0, months) / 12)
}

/** Period index of an operation relative to the start date (operations before the start → period 0) */
export function periodIndex(start: Date, date: Date, periodicity: Periodicity): number {
  const months =
    (date.getUTCFullYear() - start.getUTCFullYear()) * 12 + (date.getUTCMonth() - start.getUTCMonth())
  return Math.max(0, Math.floor(months / MONTHS_PER_PERIOD[periodicity]))
}

export function periodLabel(start: Date, index: number, periodicity: Periodicity, locale: 'uk' | 'en' = 'uk'): string {
  const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + index * MONTHS_PER_PERIOD[periodicity], 1))
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth()
  if (periodicity === 'YEAR') return String(y)
  const q = Math.floor(m / 3) + 1
  if (periodicity === 'QUARTER') return locale === 'en' ? `Quarter ${q} ${y}` : `${q} квартал ${y}`
  return `${String(m + 1).padStart(2, '0')}${locale === 'en' ? '/' : '.'}${y}`
}

/** NPV = Σ CF_t / (1 + r)^t */
export function npv(rate: number, flows: number[]): number {
  return flows.reduce((acc, cf, t) => acc + cf / Math.pow(1 + rate, t), 0)
}

/**
 * IRR is the per-period rate at which NPV = 0.
 * Newton's method with a bisection fallback. Returns null if the flows never change sign
 * (IRR doesn't exist then).
 */
export function irr(flows: number[]): number | null {
  const hasPos = flows.some((f) => f > 0)
  const hasNeg = flows.some((f) => f < 0)
  if (!hasPos || !hasNeg) return null

  // Newton
  let r = 0.1
  for (let i = 0; i < 100; i++) {
    let f = 0
    let df = 0
    for (let t = 0; t < flows.length; t++) {
      const den = Math.pow(1 + r, t)
      f += flows[t] / den
      df -= (t * flows[t]) / (den * (1 + r))
    }
    if (Math.abs(f) < 1e-9) return r
    if (df === 0 || !Number.isFinite(df)) break
    const next = r - f / df
    if (!Number.isFinite(next) || next <= -0.999999) break
    if (Math.abs(next - r) < 1e-12) return next
    r = next
  }

  // Bisection on [-0.9999; hi], widening hi until a sign change is found
  let lo = -0.9999
  let hi = 1
  let fLo = npv(lo, flows)
  let fHi = npv(hi, flows)
  while (fLo * fHi > 0 && hi < 1e6) {
    hi *= 2
    fHi = npv(hi, flows)
  }
  if (fLo * fHi > 0) return null
  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2
    const fMid = npv(mid, flows)
    if (Math.abs(fMid) < 1e-9 || (hi - lo) / 2 < 1e-12) return mid
    if (fLo * fMid < 0) {
      hi = mid
      fHi = fMid
    } else {
      lo = mid
      fLo = fMid
    }
  }
  return (lo + hi) / 2
}

/** Per-period rate → annual rate (fraction) */
export function annualize(rate: number, periodicity: Periodicity): number {
  return Math.pow(1 + rate, PERIODS_PER_YEAR[periodicity]) - 1
}

/**
 * Discounted payback period (in periods) with linear interpolation
 * within the period where the cumulative discounted flow becomes ≥ 0.
 */
export function discountedPayback(discounted: number[]): number | null {
  let cum = 0
  let wasNegative = false
  for (let t = 0; t < discounted.length; t++) {
    const prev = cum
    cum += discounted[t]
    if (cum < 0) wasNegative = true
    if (wasNegative && cum >= 0 && prev < 0) {
      return t - 1 + -prev / discounted[t]
    }
  }
  if (!wasNegative) return discounted.length > 0 ? 0 : null
  return null
}

export function buildPeriods(
  items: FlowItem[],
  start: Date,
  periodicity: Periodicity,
  periodRate: number,
  locale: 'uk' | 'en' = 'uk',
): PeriodRow[] {
  const count = items.reduce((max, it) => Math.max(max, periodIndex(start, it.date, periodicity) + 1), 1)
  const rows: PeriodRow[] = Array.from({ length: count }, (_, i) => ({
    index: i,
    label: periodLabel(start, i, periodicity, locale),
    income: 0,
    expense: 0,
    investment: 0,
    net: 0,
    discountFactor: 1 / Math.pow(1 + periodRate, i),
    discounted: 0,
    cumulative: 0,
    cumulativeDiscounted: 0,
  }))
  for (const it of items) {
    const row = rows[periodIndex(start, it.date, periodicity)]
    if (it.type === 'INCOME') row.income += it.amount
    else if (it.type === 'EXPENSE') row.expense += it.amount
    else row.investment += it.amount
  }
  let cum = 0
  let cumD = 0
  for (const row of rows) {
    row.net = row.income - row.expense - row.investment
    row.discounted = row.net * row.discountFactor
    cum += row.net
    cumD += row.discounted
    row.cumulative = round2(cum)
    row.cumulativeDiscounted = round2(cumD)
    row.income = round2(row.income)
    row.expense = round2(row.expense)
    row.investment = round2(row.investment)
  }
  return rows
}

export interface InflationSummary {
  /** expected inflation, % per year */
  rate: number
  /** income and expenses were grown with inflation */
  indexed: boolean
  /** real discount rate, % per year (Fisher) */
  realDiscountRate: number
  /** real IRR, % per year */
  realIrr: number | null
  /** operating profit and net result in start-date money */
  realProfit: number
  realNetResult: number
}

/**
 * Inflation view of the results: nominal flows are deflated to start-date money.
 * NPV does not change: real flows discounted at the real rate give the same value.
 */
export function inflationSummary(
  s: FinancialSummary,
  opts: { rate: number; indexed: boolean; annualDiscountRate: number; periodicity: Periodicity },
): InflationSummary {
  const pr = periodRateFromAnnual(opts.rate, opts.periodicity)
  let realProfit = 0
  let realNet = 0
  s.periods.forEach((p, t) => {
    const d = Math.pow(1 + pr, t)
    realProfit += (p.income - p.expense) / d
    realNet += p.net / d
  })
  return {
    rate: opts.rate,
    indexed: opts.indexed,
    realDiscountRate: round2(realRate(opts.annualDiscountRate, opts.rate)),
    realIrr: s.irr === null ? null : round2(realRate(s.irr, opts.rate)),
    realProfit: round2(realProfit),
    realNetResult: round2(realNet),
  }
}

export function analyze(
  items: FlowItem[],
  opts: { start: Date; periodicity: Periodicity; annualDiscountRate: number; locale?: 'uk' | 'en' },
): FinancialSummary {
  const periodRate = periodRateFromAnnual(opts.annualDiscountRate, opts.periodicity)
  const periods = buildPeriods(items, opts.start, opts.periodicity, periodRate, opts.locale)

  const totalIncome = periods.reduce((s, p) => s + p.income, 0)
  const totalExpense = periods.reduce((s, p) => s + p.expense, 0)
  const totalInvestment = periods.reduce((s, p) => s + p.investment, 0)
  const profit = totalIncome - totalExpense
  const netResult = profit - totalInvestment

  const flows = periods.map((p) => p.net)
  const npvValue = npv(periodRate, flows)
  // Without investments IRR is meaningless (thousands of percent), so it isn't shown
  const irrPeriod = totalInvestment > 0 ? irr(flows) : null

  // PI = PV(operating flows) / PV(investments)
  const pvOperating = periods.reduce((s, p) => s + (p.income - p.expense) * p.discountFactor, 0)
  const pvInvest = periods.reduce((s, p) => s + p.investment * p.discountFactor, 0)

  const dppPeriods = discountedPayback(periods.map((p) => p.discounted))

  return {
    totalIncome: round2(totalIncome),
    totalExpense: round2(totalExpense),
    totalInvestment: round2(totalInvestment),
    profit: round2(profit),
    netResult: round2(netResult),
    salesMargin: totalIncome > 0 ? round2((profit / totalIncome) * 100) : null,
    costProfitability: totalExpense > 0 ? round2((profit / totalExpense) * 100) : null,
    npv: round2(npvValue),
    irr: irrPeriod === null ? null : round2(annualize(irrPeriod, opts.periodicity) * 100),
    pi: pvInvest > 0 ? Math.round((pvOperating / pvInvest) * 1000) / 1000 : null,
    dppPeriods: dppPeriods === null ? null : round2(dppPeriods),
    dppYears: dppPeriods === null ? null : round2(dppPeriods / PERIODS_PER_YEAR[opts.periodicity]),
    roi: totalInvestment > 0 ? round2((netResult / totalInvestment) * 100) : null,
    periodRate,
    periods,
  }
}
