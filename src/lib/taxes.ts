/**
 * Simplified Ukrainian taxes, computed month by month from the project's own operations.
 * Pure functions with no DB access.
 *
 * Regimes:
 *  - FOP1 / FOP2: fixed single tax + fixed military levy + minimum ЄСВ (social contribution) every month;
 *  - FOP3: 5 % of income (3 % for VAT payers; VAT itself is not modelled) + 1 % military levy + minimum ЄСВ;
 *  - FOP_GENERAL: 18 % personal income tax + 5 % military levy on net income, ЄСВ 22 % of net income;
 *  - COMPANY (LLC): 18 % corporate profit tax.
 * Profit-based taxes use the year-to-date profit, so an early loss offsets later profit within a year.
 *
 * Employees: gross salary is an expense (unless salaries are already entered as operations);
 * the employer adds 22 % ЄСВ on top. 18 % income tax and 5 % military levy are withheld from the
 * gross salary, so they are not an extra cost; they only reduce the take-home pay.
 */

export type TaxRegime = 'NONE' | 'FOP1' | 'FOP2' | 'FOP3' | 'FOP3_VAT' | 'FOP_GENERAL' | 'COMPANY'
export const TAX_REGIMES: TaxRegime[] = ['NONE', 'FOP1', 'FOP2', 'FOP3', 'FOP3_VAT', 'FOP_GENERAL', 'COMPANY']

export type TaxKind = 'SINGLE' | 'ESV_SELF' | 'MILITARY' | 'INCOME_TAX' | 'PROFIT_TAX' | 'SALARY' | 'ESV_STAFF'
export const TAX_KINDS: TaxKind[] = ['SINGLE', 'ESV_SELF', 'MILITARY', 'INCOME_TAX', 'PROFIT_TAX', 'SALARY', 'ESV_STAFF']

/** Statutory bases by year: minimum wage and subsistence minimum for able-bodied persons, UAH per month */
export const TAX_BASES: Record<number, { minWage: number; subsistence: number }> = {
  2024: { minWage: 8000, subsistence: 3028 },
  2025: { minWage: 8000, subsistence: 3028 },
  2026: { minWage: 8647, subsistence: 3328 },
}

export const RATES = {
  esv: 0.22,
  esvMaxBases: 20,
  pit: 0.18,
  militaryStaff: 0.05,
  militaryGeneral: 0.05,
  militaryFop3: 0.01,
  fop3: 0.05,
  fop3Vat: 0.03,
  profit: 0.18,
  fop1SingleOfSubsistence: 0.1,
  fop2SingleOfMinWage: 0.2,
  militaryFixedOfMinWage: 0.1,
}

/**
 * Bases for a year in the project currency; years outside the table use the nearest known year.
 * uahPerUnit is the UAH price of one unit of the project currency (1 for UAH projects):
 * the statutory bases are set in hryvnias, so a USD project pays ЄСВ of 22 % × 8 647 UAH, not × 8 647 USD.
 */
export function basesFor(year: number, uahPerUnit = 1) {
  const years = Object.keys(TAX_BASES).map(Number)
  const nearest = years.reduce((a, b) => (Math.abs(b - year) < Math.abs(a - year) ? b : a))
  const { minWage, subsistence } = TAX_BASES[nearest]
  return { minWage: minWage / uahPerUnit, subsistence: subsistence / uahPerUnit }
}

export interface TaxEmployee {
  role: string
  count: number
  /** gross monthly salary per person */
  salary: number
  startDate: Date
  endDate: Date | null
}

export interface TaxInput {
  regime: TaxRegime
  start: Date
  operations: { date: Date; type: 'INCOME' | 'EXPENSE' | 'INVESTMENT'; amount: number }[]
  employees: TaxEmployee[]
  /** salaries are already entered as operations: only the employer's ЄСВ is added */
  payrollInOps: boolean
  /** salary growth factor for a month (inflation indexing); 1 if omitted */
  salaryIndex?: (month: Date) => number
  /** UAH per unit of the project currency, for the hryvnia-denominated fixed taxes; 1 if omitted */
  uahPerUnit?: number
}

export interface TaxLine {
  /** first day of the month (UTC) */
  month: Date
  kind: TaxKind
  amount: number
}

const round = (n: number) => Math.round(n * 100) / 100
const monthKey = (d: Date) => d.getUTCFullYear() * 12 + d.getUTCMonth()
const fromKey = (k: number) => new Date(Date.UTC(Math.floor(k / 12), k % 12, 1))

/** Employer's monthly ЄСВ for one person: 22 % of the salary, at least of the minimum wage, at most of 20 minimum wages */
export function staffEsv(salary: number, year: number, uahPerUnit = 1) {
  const { minWage } = basesFor(year, uahPerUnit)
  return round(RATES.esv * Math.min(Math.max(salary, minWage), RATES.esvMaxBases * minWage))
}

/** Take-home pay after the withheld income tax and military levy */
export const netSalary = (salary: number) => round(salary * (1 - RATES.pit - RATES.militaryStaff))

/** Monthly tax and payroll lines for the whole project horizon */
export function computeTaxes({ regime, start, operations, employees, payrollInOps, salaryIndex, uahPerUnit = 1 }: TaxInput): TaxLine[] {
  if (regime === 'NONE' && employees.length === 0) return []
  const income = new Map<number, number>()
  const expense = new Map<number, number>()
  let last = -Infinity
  for (const o of operations) {
    const k = monthKey(o.date)
    last = Math.max(last, k)
    if (o.type === 'INCOME') income.set(k, (income.get(k) ?? 0) + o.amount)
    else if (o.type === 'EXPENSE') expense.set(k, (expense.get(k) ?? 0) + o.amount)
  }
  for (const e of employees) last = Math.max(last, monthKey(e.endDate ?? e.startDate))
  const first = monthKey(start)
  if (!Number.isFinite(last) || last < first) return []

  const lines: TaxLine[] = []
  const push = (k: number, kind: TaxKind, amount: number) => {
    if (amount > 0.004) lines.push({ month: fromKey(k), kind, amount: round(amount) })
  }

  let year = -1
  let ytdProfit = 0
  let ytdTaxed = 0
  for (let k = first; k <= last; k++) {
    const month = fromKey(k)
    const y = month.getUTCFullYear()
    if (y !== year) {
      year = y
      ytdProfit = 0
      ytdTaxed = 0
    }
    const { minWage, subsistence } = basesFor(y, uahPerUnit)
    const monthEnd = fromKey(k + 1).getTime() - 1

    // payroll
    let payroll = 0
    let esvStaff = 0
    const grow = salaryIndex ? salaryIndex(month) : 1
    for (const e of employees) {
      if (e.startDate.getTime() > monthEnd || (e.endDate && e.endDate.getTime() < month.getTime())) continue
      const salary = e.salary * grow
      payroll += salary * e.count
      esvStaff += staffEsv(salary, y, uahPerUnit) * e.count
    }
    if (!payrollInOps) push(k, 'SALARY', payroll)
    push(k, 'ESV_STAFF', esvStaff)

    const inc = income.get(k) ?? 0
    const minEsv = RATES.esv * minWage
    switch (regime) {
      case 'FOP1':
        push(k, 'SINGLE', RATES.fop1SingleOfSubsistence * subsistence)
        push(k, 'MILITARY', RATES.militaryFixedOfMinWage * minWage)
        push(k, 'ESV_SELF', minEsv)
        break
      case 'FOP2':
        push(k, 'SINGLE', RATES.fop2SingleOfMinWage * minWage)
        push(k, 'MILITARY', RATES.militaryFixedOfMinWage * minWage)
        push(k, 'ESV_SELF', minEsv)
        break
      case 'FOP3':
      case 'FOP3_VAT':
        push(k, 'SINGLE', (regime === 'FOP3' ? RATES.fop3 : RATES.fop3Vat) * inc)
        push(k, 'MILITARY', RATES.militaryFop3 * inc)
        push(k, 'ESV_SELF', minEsv)
        break
      case 'FOP_GENERAL':
      case 'COMPANY': {
        // generated payroll is a deductible expense; with payrollInOps it is already in `expense`
        const profit = inc - (expense.get(k) ?? 0) - (payrollInOps ? 0 : payroll) - esvStaff
        ytdProfit += profit
        const base = Math.max(0, ytdProfit)
        const delta = base - ytdTaxed
        if (delta > 0) {
          ytdTaxed = base
          if (regime === 'COMPANY') push(k, 'PROFIT_TAX', RATES.profit * delta)
          else {
            push(k, 'INCOME_TAX', RATES.pit * delta)
            push(k, 'MILITARY', RATES.militaryGeneral * delta)
          }
        }
        if (regime === 'FOP_GENERAL' && profit > 0) {
          push(k, 'ESV_SELF', Math.min(Math.max(RATES.esv * profit, minEsv), RATES.esv * RATES.esvMaxBases * minWage))
        }
        break
      }
    }
  }
  return lines
}

/** Date the generated expense is booked on: the last day of its month */
export const lineDate = (l: TaxLine) => new Date(Date.UTC(l.month.getUTCFullYear(), l.month.getUTCMonth() + 1, 0))

/** Everything needed to recompute the monthly taxes when income or expenses change (serializable for the client) */
export interface TaxScenarioInput {
  regime: TaxRegime
  /** first month of the monthly series, YYYY-MM-DD */
  start: string
  /** monthly income and expenses without taxes and generated payroll */
  income: number[]
  expense: number[]
  employees: { count: number; salary: number; startDate: string; endDate: string | null }[]
  payrollInOps: boolean
  uahPerUnit: number
  /** salary growth factor per month of the series (inflation indexing) */
  salaryIndex: number[]
}

/**
 * Monthly taxes and generated payroll for income × ki and expenses × ke, aligned with the series.
 * Scenarios use it so that more income means more turnover tax, higher costs mean less profit tax,
 * fixed taxes stay fixed and salaries (with their ЄСВ) move together with the other expenses.
 */
export function taxScenario(input: TaxScenarioInput): (ki: number, ke: number) => number[] {
  const start = new Date(input.start + 'T00:00:00Z')
  const y0 = start.getUTCFullYear()
  const m0 = start.getUTCMonth()
  const n = input.income.length
  const at = (d: Date) => (d.getUTCFullYear() - y0) * 12 + d.getUTCMonth() - m0
  const employees = input.employees.map((e) => ({
    role: '',
    count: e.count,
    salary: e.salary,
    startDate: new Date(e.startDate + 'T00:00:00Z'),
    endDate: e.endDate ? new Date(e.endDate + 'T00:00:00Z') : null,
  }))
  const salaryIndex = (month: Date) => input.salaryIndex[at(month)] ?? 1
  return (ki, ke) => {
    const operations: TaxInput['operations'] = []
    for (let m = 0; m < n; m++) {
      const date = new Date(Date.UTC(y0, m0 + m, 15))
      if (input.income[m]) operations.push({ date, type: 'INCOME', amount: input.income[m] * ki })
      if (input.expense[m]) operations.push({ date, type: 'EXPENSE', amount: input.expense[m] * ke })
    }
    const lines = computeTaxes({
      regime: input.regime,
      start,
      operations,
      employees: employees.map((e) => ({ ...e, salary: e.salary * ke })),
      payrollInOps: input.payrollInOps,
      salaryIndex,
      uahPerUnit: input.uahPerUnit,
    })
    const out = new Array<number>(n).fill(0)
    for (const l of lines) {
      const i = at(l.month)
      if (i >= 0 && i < n) out[i] += l.amount
    }
    return out
  }
}
