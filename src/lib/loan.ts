/**
 * Monthly repayment schedule for a loan (and lease).
 * The rate is annual %; monthly rate = annual / 12, as Ukrainian banks compute it.
 */

import { addMonthsClamped } from './recurrence.ts'

export type LoanMethod = 'ANNUITY' | 'EQUAL_PRINCIPAL' | 'BULLET'

export type LoanInput = {
  amount: number
  /** annual % */
  annualRate: number
  /** term in months */
  months: number
  method: LoanMethod
  /** interest-only for the first months */
  graceMonths?: number
  /** disbursement date; the first payment is a month later */
  start: Date
}

export type LoanRow = { n: number; date: Date; payment: number; interest: number; principal: number; balance: number }

export type LoanSchedule = {
  rows: LoanRow[]
  totalInterest: number
  totalPaid: number
  /** largest monthly payment */
  maxPayment: number
  /** payment after the grace period (same every month for an annuity) */
  regularPayment: number
}

const round2 = (x: number) => Math.round(x * 100) / 100

/** Annuity payment: the same amount every month */
export function annuityPayment(amount: number, monthlyRate: number, months: number): number {
  if (months <= 0) return 0
  if (monthlyRate === 0) return amount / months
  return (amount * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months))
}

export function loanSchedule({ amount, annualRate, months, method, graceMonths = 0, start }: LoanInput): LoanSchedule {
  const r = annualRate / 100 / 12
  const grace = Math.min(Math.max(0, Math.floor(graceMonths)), Math.max(0, months - 1))
  const amortMonths = months - grace
  const annuity = annuityPayment(amount, r, amortMonths)
  const rows: LoanRow[] = []
  let balance = amount
  for (let n = 1; n <= months; n++) {
    const interest = balance * r
    let principal = 0
    if (n > grace) {
      if (method === 'ANNUITY') principal = annuity - interest
      else if (method === 'EQUAL_PRINCIPAL') principal = amount / amortMonths
      else principal = n === months ? balance : 0
    }
    if (n === months) principal = balance // leftover kopecks go into the last payment
    balance -= principal
    rows.push({
      n,
      date: addMonthsClamped(start, n),
      payment: round2(interest + principal),
      interest: round2(interest),
      principal: round2(principal),
      balance: round2(Math.max(0, balance)),
    })
  }
  const totalInterest = round2(rows.reduce((s, x) => s + x.interest, 0))
  const totalPaid = round2(amount + totalInterest)
  return {
    rows,
    totalInterest,
    totalPaid,
    maxPayment: rows.reduce((m, x) => Math.max(m, x.payment), 0),
    regularPayment: rows[grace]?.payment ?? 0,
  }
}
