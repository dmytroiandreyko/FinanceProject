/**
 * Регулярні операції: дати повторень від першої дати до кінцевої включно.
 * Якщо в місяці немає такого числа (31 у лютому), береться останній день місяця.
 */

export type Repeat = 'NONE' | 'MONTH' | 'QUARTER' | 'YEAR'

export const REPEAT_MONTHS: Record<Exclude<Repeat, 'NONE'>, number> = { MONTH: 1, QUARTER: 3, YEAR: 12 }

/** Найбільша кількість операцій, яку можна створити однією дією */
export const MAX_REPEATS = 120

export function addMonthsClamped(start: Date, months: number): Date {
  const y = start.getUTCFullYear()
  const m = start.getUTCMonth() + months
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m, Math.min(start.getUTCDate(), lastDay)))
}

/** Дати серії; null — якщо повторень більше за MAX_REPEATS */
export function repeatDates(start: Date, until: Date, repeat: Exclude<Repeat, 'NONE'>): Date[] | null {
  const step = REPEAT_MONTHS[repeat]
  const out: Date[] = []
  for (let k = 0; ; k++) {
    const d = addMonthsClamped(start, k * step)
    if (d > until) break
    if (out.length === MAX_REPEATS) return null
    out.push(d)
  }
  return out
}
