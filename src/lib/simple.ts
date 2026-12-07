/**
 * Проста аналітика «людською мовою» — по місяцях, без дисконтування:
 *  - коли проєкт окупиться (накопичений прибуток перекриє вкладене);
 *  - коли будуть віддані кредити і скільки ще винні;
 *  - скільки бізнес заробляє на місяць;
 *  - скільки грошей на рахунку щомісяця (джерела + доходи − витрати − вкладення − повернення боргу).
 */

import type { FinancingItemData } from './financing.ts'
import { itemSchedule } from './financing.ts'

export type SimpleOperation = { date: Date; type: 'INCOME' | 'EXPENSE' | 'INVESTMENT'; amount: number }

export type SimpleMonth = {
  /** перший день місяця */
  month: Date
  income: number
  expense: number
  investment: number
  /** доходи − витрати */
  profit: number
  /** гроші, що надійшли з джерел (власні, кредит, грант…) */
  funding: number
  /** повернення тіла кредитів */
  debtRepaid: number
  /** накопичено: доходи − витрати − вкладення */
  cumulative: number
  /** гроші на рахунку наприкінці місяця */
  cash: number
}

export type SimpleLoan = {
  name: string
  amount: number
  monthlyPayment: number
  totalInterest: number
  firstPayment: Date
  lastPayment: Date
  /** скільки боргу лишилось на сьогодні */
  remaining: number
  paidOff: boolean
}

export type SimpleOverview = {
  months: SimpleMonth[]
  totalInvested: number
  /** місяць, у якому накопичений прибуток уперше перекрив вкладене; null — ще не окупився */
  paybackMonth: Date | null
  /** скільки місяців минуло від місяця першого вкладення до місяця окупності */
  paybackMonths: number | null
  /** скільки ще бракує до окупності (якщо не окупився) */
  paybackShortfall: number
  /** середній прибуток на місяць — від першого до останнього місяця з доходами (включно з місяцями без доходу) */
  avgMonthlyProfit: number | null
  /** скільки місяців бізнес працює (від першого до останнього доходу) */
  monthsWithIncome: number
  loans: SimpleLoan[]
  /** коли буде повернено останній кредит */
  debtFreeMonth: Date | null
  debtRemaining: number
  /** чи внесено джерела грошей (без них залишок на рахунку не має сенсу) */
  hasFunding: boolean
  /** найменший залишок грошей і коли */
  minCash: number | null
  minCashMonth: Date | null
}

const FUNDING_KINDS = ['OWN_FUNDS', 'LOAN', 'GRANT', 'INVESTOR', 'OTHER_SOURCE'] as const

const monthStart = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))
const monthKey = (d: Date) => d.getUTCFullYear() * 12 + d.getUTCMonth()
const round2 = (x: number) => Math.round(x * 100) / 100

export function simpleOverview(ops: SimpleOperation[], financing: FinancingItemData[], today: Date = new Date()): SimpleOverview {
  const schedules = financing.filter((x) => x.kind === 'LOAN').map((x) => ({ item: x, s: itemSchedule(x)! }))
  const fundingItems = financing.filter((x) => (FUNDING_KINDS as readonly string[]).includes(x.kind))

  const dates = [
    ...ops.map((o) => o.date),
    ...fundingItems.map((x) => x.date),
    ...schedules.flatMap(({ s }) => s.rows.map((r) => r.date)),
  ]
  const empty: SimpleOverview = {
    months: [],
    totalInvested: 0,
    paybackMonth: null,
    paybackMonths: null,
    paybackShortfall: 0,
    avgMonthlyProfit: null,
    monthsWithIncome: 0,
    loans: [],
    debtFreeMonth: null,
    debtRemaining: 0,
    hasFunding: fundingItems.length > 0,
    minCash: null,
    minCashMonth: null,
  }
  if (dates.length === 0) return empty

  const first = Math.min(...dates.map(monthKey))
  const last = Math.max(...dates.map(monthKey))
  const months: SimpleMonth[] = []
  for (let k = first; k <= last; k++) {
    months.push({
      month: new Date(Date.UTC(Math.floor(k / 12), k % 12, 1)),
      income: 0,
      expense: 0,
      investment: 0,
      profit: 0,
      funding: 0,
      debtRepaid: 0,
      cumulative: 0,
      cash: 0,
    })
  }
  const at = (d: Date) => months[monthKey(d) - first]

  for (const o of ops) {
    const m = at(o.date)
    if (o.type === 'INCOME') m.income += o.amount
    else if (o.type === 'EXPENSE') m.expense += o.amount
    else m.investment += o.amount
  }
  for (const x of fundingItems) at(x.date).funding += x.amount
  for (const { s } of schedules) for (const r of s.rows) at(r.date).debtRepaid += r.principal

  let cumulative = 0
  let cash = 0
  for (const m of months) {
    m.profit = m.income - m.expense
    cumulative += m.profit - m.investment
    cash += m.funding + m.profit - m.investment - m.debtRepaid
    m.cumulative = round2(cumulative)
    m.cash = round2(cash)
    for (const k of ['income', 'expense', 'investment', 'profit', 'funding', 'debtRepaid'] as const) m[k] = round2(m[k])
  }

  // Окупність: перший місяць, після якого накопичене вже не опускається нижче нуля
  const totalInvested = round2(months.reduce((s, m) => s + m.investment, 0))
  let paybackIdx: number | null = null
  if (totalInvested > 0) {
    for (let i = months.length - 1; i >= 0; i--) {
      if (months[i].cumulative >= 0) paybackIdx = i
      else break
    }
  }
  const firstInvestIdx = months.findIndex((m) => m.investment > 0)
  const lastCumulative = months.at(-1)!.cumulative

  // Якщо дохід вноситься раз на квартал, середнє рахуємо по всіх місяцях між першим і останнім доходом
  const firstIncome = months.findIndex((m) => m.income > 0)
  const lastIncome = months.findLastIndex((m) => m.income > 0)
  const workMonths = firstIncome < 0 ? [] : months.slice(firstIncome, lastIncome + 1)
  const loans: SimpleLoan[] = schedules.map(({ item, s }) => {
    const lastRow = s.rows.at(-1)!
    const paidRows = s.rows.filter((r) => r.date <= today)
    return {
      name: item.name,
      amount: item.amount,
      monthlyPayment: s.regularPayment,
      totalInterest: s.totalInterest,
      firstPayment: s.rows[0].date,
      lastPayment: lastRow.date,
      remaining: paidRows.length ? paidRows.at(-1)!.balance : item.amount,
      paidOff: lastRow.date <= today,
    }
  })
  const lastPayments = loans.map((l) => l.lastPayment.getTime())

  const withCash = fundingItems.length > 0
  let minIdx = 0
  months.forEach((m, i) => {
    if (m.cash < months[minIdx].cash) minIdx = i
  })

  return {
    months,
    totalInvested,
    paybackMonth: paybackIdx === null ? null : months[paybackIdx].month,
    paybackMonths: paybackIdx === null ? null : Math.max(1, paybackIdx - Math.max(0, firstInvestIdx)),
    paybackShortfall: paybackIdx === null && totalInvested > 0 ? round2(Math.max(0, -lastCumulative)) : 0,
    avgMonthlyProfit: workMonths.length ? round2(workMonths.reduce((s, m) => s + m.profit, 0) / workMonths.length) : null,
    monthsWithIncome: workMonths.length,
    loans,
    debtFreeMonth: lastPayments.length ? monthStart(new Date(Math.max(...lastPayments))) : null,
    debtRemaining: round2(loans.reduce((s, l) => s + l.remaining, 0)),
    hasFunding: withCash,
    minCash: withCash ? months[minIdx].cash : null,
    minCashMonth: withCash ? months[minIdx].month : null,
  }
}
