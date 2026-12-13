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
  /** discounted payback period, in display periods */
  dppPeriods: number | null
  /** discounted payback period, in years */
  dppYears: number | null
  roi: number | null
  /** discount rate per display period */
  periodRate: number
  /** display rows (months, quarters or years) */
  periods: PeriodRow[]
  /**
   * Monthly rows the indicators are computed from. Grouping changes only how the results are shown:
   * NPV, IRR, PI and DPP are the same whether the table is by month, quarter or year
   * (aggregating first would treat a whole year's flows as if they all happened on its first day).
   */
  monthly: PeriodRow[]
  /** index in `monthly` of the month the flows are valued at (the project start) */
  baseIndex: number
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

/**
 * Annual rate (%) → the equivalent monthly rate (%), compounded: (1 + a)^(1/12) − 1.
 * Shown next to IRR: a quick payback makes the annual figure huge (18.55 % a month is 670 % a year).
 */
export function monthlyRate(annualPercent: number): number {
  return periodRateFromAnnual(annualPercent, 'MONTH') * 100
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

/**
 * First day of the calendar period containing the date: the month, the quarter (Jan/Apr/Jul/Oct) or the year.
 * Periods are always calendar ones, so "Q3" holds July–September whatever day the project starts on.
 */
export function periodAnchor(date: Date, periodicity: Periodicity): Date {
  const m = date.getUTCMonth()
  const month = periodicity === 'YEAR' ? 0 : periodicity === 'QUARTER' ? m - (m % 3) : m
  return new Date(Date.UTC(date.getUTCFullYear(), month, 1))
}

/** Period index of an operation relative to the start date's calendar period (operations before the start → period 0) */
export function periodIndex(start: Date, date: Date, periodicity: Periodicity): number {
  const a = periodAnchor(start, periodicity)
  const months = (date.getUTCFullYear() - a.getUTCFullYear()) * 12 + (date.getUTCMonth() - a.getUTCMonth())
  return Math.max(0, Math.floor(months / MONTHS_PER_PERIOD[periodicity]))
}

export function periodLabel(start: Date, index: number, periodicity: Periodicity, locale: 'uk' | 'en' = 'uk'): string {
  const a = periodAnchor(start, periodicity)
  const d = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + index * MONTHS_PER_PERIOD[periodicity], 1))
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
  baseIndex = 0,
): PeriodRow[] {
  const count = items.reduce((max, it) => Math.max(max, periodIndex(start, it.date, periodicity) + 1), 1)
  const rows: PeriodRow[] = Array.from({ length: count }, (_, i) => ({
    index: i,
    label: periodLabel(start, i, periodicity, locale),
    income: 0,
    expense: 0,
    investment: 0,
    net: 0,
    discountFactor: 1 / Math.pow(1 + periodRate, i - baseIndex),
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
  const pr = periodRateFromAnnual(opts.rate, 'MONTH')
  let realProfit = 0
  let realNet = 0
  s.monthly.forEach((p, i) => {
    const d = Math.pow(1 + pr, i - s.baseIndex)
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
  opts: {
    start: Date
    periodicity: Periodicity
    annualDiscountRate: number
    locale?: 'uk' | 'en'
    /**
     * Date the flows are valued at (the project start). Operations entered before it are compounded forward
     * instead of moving t = 0, so an early operation doesn't shift the discounting of all the others.
     */
    valuationDate?: Date
  },
): FinancialSummary {
  const monthRate = periodRateFromAnnual(opts.annualDiscountRate, 'MONTH')
  const baseIndex = opts.valuationDate ? periodIndex(opts.start, opts.valuationDate, 'MONTH') : 0
  const monthly = buildPeriods(items, opts.start, 'MONTH', monthRate, opts.locale, baseIndex)

  const step = MONTHS_PER_PERIOD[opts.periodicity]
  const periodRate = periodRateFromAnnual(opts.annualDiscountRate, opts.periodicity)
  let periods = monthly
  if (step > 1) {
    // display rows: sums of the months, discounted month by month
    const first = periodAnchor(opts.start, 'MONTH')
    const anchor = periodAnchor(opts.start, opts.periodicity)
    const lead = (first.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + first.getUTCMonth() - anchor.getUTCMonth()
    const count = Math.floor((lead + monthly.length - 1) / step) + 1
    periods = Array.from({ length: count }, (_, i) => ({
      index: i,
      label: periodLabel(opts.start, i, opts.periodicity, opts.locale),
      income: 0,
      expense: 0,
      investment: 0,
      net: 0,
      // factor at the start of the period; the discounted sum uses each month's own factor
      discountFactor: 1 / Math.pow(1 + monthRate, i * step - lead - baseIndex),
      discounted: 0,
      cumulative: 0,
      cumulativeDiscounted: 0,
    }))
    for (const m of monthly) {
      const row = periods[Math.floor((m.index + lead) / step)]
      row.income += m.income
      row.expense += m.expense
      row.investment += m.investment
      row.net += m.net
      row.discounted += m.discounted
    }
    let cum = 0
    let cumD = 0
    for (const row of periods) {
      cum += row.net
      cumD += row.discounted
      row.income = round2(row.income)
      row.expense = round2(row.expense)
      row.investment = round2(row.investment)
      row.net = round2(row.net)
      row.discounted = round2(row.discounted)
      row.cumulative = round2(cum)
      row.cumulativeDiscounted = round2(cumD)
    }
  }

  const totalIncome = monthly.reduce((s, p) => s + p.income, 0)
  const totalExpense = monthly.reduce((s, p) => s + p.expense, 0)
  const totalInvestment = monthly.reduce((s, p) => s + p.investment, 0)
  const profit = totalIncome - totalExpense
  const netResult = profit - totalInvestment

  const npvValue = monthly.reduce((s, p) => s + p.discounted, 0)
  // Without investments IRR is meaningless (thousands of percent), so it isn't shown
  const irrMonth = totalInvestment > 0 ? irr(monthly.map((p) => p.net)) : null

  // PI = PV(operating flows) / PV(investments)
  const pvOperating = monthly.reduce((s, p) => s + (p.income - p.expense) * p.discountFactor, 0)
  const pvInvest = monthly.reduce((s, p) => s + p.investment * p.discountFactor, 0)

  const dppMonths = discountedPayback(monthly.map((p) => p.discounted))

  return {
    totalIncome: round2(totalIncome),
    totalExpense: round2(totalExpense),
    totalInvestment: round2(totalInvestment),
    profit: round2(profit),
    netResult: round2(netResult),
    salesMargin: totalIncome > 0 ? round2((profit / totalIncome) * 100) : null,
    costProfitability: totalExpense > 0 ? round2((profit / totalExpense) * 100) : null,
    npv: round2(npvValue),
    irr: irrMonth === null ? null : round2(annualize(irrMonth, 'MONTH') * 100),
    pi: pvInvest > 0 ? Math.round((pvOperating / pvInvest) * 1000) / 1000 : null,
    dppPeriods: dppMonths === null ? null : round2(dppMonths / step),
    dppYears: dppMonths === null ? null : round2(dppMonths / 12),
    roi: totalInvestment > 0 ? round2((netResult / totalInvestment) * 100) : null,
    periodRate,
    periods,
    monthly,
    baseIndex,
  }
}
