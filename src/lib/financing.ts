/**
 * Вкладка «Фінансування»: джерела грошей і вкладення.
 * Кожен запис автоматично перетворюється на операції, з яких рахується аналітика:
 *  - кредит → щомісячні відсотки (витрата); саме тіло кредиту — не витрата, а повернення боргу;
 *  - лізинг → аванс (вкладення) + щомісячні платежі (витрата);
 *  - оренда → щомісячна оренда (витрата) + депозит (вкладення);
 *  - обладнання, інші вкладення → вкладення на дату;
 *  - власні кошти, грант, інвестор → операцій не створюють, це джерела грошей.
 */

import { loanSchedule, type LoanMethod, type LoanSchedule } from './loan.ts'
import { addMonthsClamped } from './recurrence.ts'

export const SOURCE_KINDS = ['OWN_FUNDS', 'LOAN', 'GRANT', 'INVESTOR', 'LEASING', 'OTHER_SOURCE'] as const
export const USE_KINDS = ['EQUIPMENT', 'RENT', 'OTHER'] as const
export type FinancingKind = (typeof SOURCE_KINDS)[number] | (typeof USE_KINDS)[number]

export const isSource = (k: FinancingKind) => (SOURCE_KINDS as readonly string[]).includes(k)

/** Які поля потрібні для кожного типу */
export const KIND_FIELDS: Record<FinancingKind, { rate?: true; months?: true; grace?: true; method?: true; upfront?: true; share?: true }> = {
  OWN_FUNDS: {},
  OTHER_SOURCE: {},
  GRANT: {},
  INVESTOR: { share: true },
  LOAN: { rate: true, months: true, grace: true, method: true },
  LEASING: { rate: true, months: true, upfront: true },
  EQUIPMENT: { months: true },
  RENT: { months: true, upfront: true },
  OTHER: {},
}

export type FinancingItemData = {
  kind: FinancingKind
  name: string
  amount: number
  date: Date
  rate: number | null
  months: number | null
  graceMonths: number
  method: LoanMethod | null
  upfront: number | null
  share: number | null
}

/** Системні категорії для згенерованих операцій: [українська, англійська, тип] */
export const FINANCING_CATEGORIES = {
  interest: ['Відсотки за кредитом', 'Loan interest', 'EXPENSE'],
  leasing: ['Лізингові платежі', 'Leasing payments', 'EXPENSE'],
  rent: ['Оренда', 'Rent', 'EXPENSE'],
  deposit: ['Депозит за оренду', 'Rent deposit', 'INVESTMENT'],
  leasingAdvance: ['Аванс за лізингом', 'Leasing advance', 'INVESTMENT'],
  equipment: ['Обладнання', 'Equipment', 'INVESTMENT'],
  other: ['Інші вкладення', 'Other investments', 'INVESTMENT'],
} as const satisfies Record<string, readonly [string, string, 'INCOME' | 'EXPENSE' | 'INVESTMENT']>

export type FinancingCategory = keyof typeof FINANCING_CATEGORIES

export type GeneratedOperation = { category: FinancingCategory; amount: number; date: Date; description: string }

/** Графік платежів для кредиту чи лізингу (для лізингу — на суму без авансу) */
export function itemSchedule(item: FinancingItemData): LoanSchedule | null {
  if (item.kind === 'LOAN') {
    return loanSchedule({
      amount: item.amount,
      annualRate: item.rate ?? 0,
      months: item.months ?? 1,
      method: item.method ?? 'ANNUITY',
      graceMonths: item.graceMonths,
      start: item.date,
    })
  }
  if (item.kind === 'LEASING') {
    return loanSchedule({
      amount: Math.max(0, item.amount - (item.upfront ?? 0)),
      annualRate: item.rate ?? 0,
      months: item.months ?? 1,
      method: 'ANNUITY',
      start: item.date,
    })
  }
  return null
}

/** Знос обладнання на місяць (рівномірно за строк служби) */
export function monthlyDepreciation(item: FinancingItemData): number | null {
  if (item.kind !== 'EQUIPMENT' || !item.months) return null
  return Math.round((item.amount / item.months) * 100) / 100
}

/** Операції, які створює запис */
export function generateOperations(item: FinancingItemData): GeneratedOperation[] {
  const name = item.name
  switch (item.kind) {
    case 'LOAN':
      return itemSchedule(item)!
        .rows.filter((r) => r.interest > 0)
        .map((r) => ({ category: 'interest', amount: r.interest, date: r.date, description: `${name} · ${r.n}` }))
    case 'LEASING': {
      const out: GeneratedOperation[] = []
      if (item.upfront) out.push({ category: 'leasingAdvance', amount: item.upfront, date: item.date, description: name })
      for (const r of itemSchedule(item)!.rows) {
        if (r.payment > 0) out.push({ category: 'leasing', amount: r.payment, date: r.date, description: `${name} · ${r.n}` })
      }
      return out
    }
    case 'RENT': {
      const out: GeneratedOperation[] = []
      if (item.upfront) out.push({ category: 'deposit', amount: item.upfront, date: item.date, description: name })
      for (let k = 0; k < (item.months ?? 1); k++) {
        out.push({ category: 'rent', amount: item.amount, date: addMonthsClamped(item.date, k), description: `${name} · ${k + 1}` })
      }
      return out
    }
    case 'EQUIPMENT':
      return [{ category: 'equipment', amount: item.amount, date: item.date, description: name }]
    case 'OTHER':
      return [{ category: 'other', amount: item.amount, date: item.date, description: name }]
    default:
      return []
  }
}

/** Скільки грошей потрібно на старті за записом вкладення (для порівняння з джерелами) */
export function upfrontNeed(item: FinancingItemData): number {
  switch (item.kind) {
    case 'EQUIPMENT':
    case 'OTHER':
    case 'LEASING': // обладнання в лізинг — теж вкладення; аванс платиться з власних грошей
      return item.amount
    case 'RENT':
      return (item.upfront ?? 0) + item.amount // депозит + перший місяць
    default:
      return 0
  }
}

/** Скільки грошей дає джерело (для лізингу — профінансована частина, без авансу) */
export function sourceAmount(item: FinancingItemData): number {
  if (item.kind === 'LEASING') return Math.max(0, item.amount - (item.upfront ?? 0))
  return isSource(item.kind) ? item.amount : 0
}
