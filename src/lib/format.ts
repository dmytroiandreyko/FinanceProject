import { intlLocale, translator, type DictKey, type Locale } from '../i18n/index.ts'

export type Unit = 'year' | 'MONTH' | 'QUARTER' | 'YEAR' | 'period'

const SYMBOLS: Record<string, string> = { UAH: '₴', USD: '$', EUR: '€' }

/** Formatters for a given locale (numbers, money, dates, plural forms) */
export function createFormat(locale: Locale) {
  const loc = intlLocale(locale)
  const t = translator(locale)
  const rules = new Intl.PluralRules(loc)
  const fixed = (digits: number) => new Intl.NumberFormat(loc, { minimumFractionDigits: digits, maximumFractionDigits: digits })
  const nf2 = fixed(2)

  const num = (value: number, digits = 2) => (digits === 2 ? nf2 : fixed(digits)).format(value)
  const money = (value: number, currency = 'UAH') => `${nf2.format(value)} ${SYMBOLS[currency] ?? currency}`
  const pct = (value: number | null) => (value === null ? '—' : `${num(value)} %`)

  /** "2 роки", "1,5 року", "5 years": word form per the language rules */
  const plural = (value: number, unit: Unit) => {
    const rounded = Math.round(value * 100) / 100
    const text = new Intl.NumberFormat(loc, { maximumFractionDigits: 2 }).format(rounded)
    const form = rules.select(rounded)
    const safe = form === 'zero' || form === 'two' ? 'other' : form
    return `${text} ${t(`unit.${unit}.${safe}` as DictKey)}`
  }

  return {
    locale,
    t,
    num,
    money,
    pct,
    plural,
    years: (value: number | null) => (value === null ? t('notPaidBack') : plural(value, 'year')),
    date: (value: string | Date) => {
      const d = typeof value === 'string' ? new Date(value) : value
      return d.toLocaleDateString(loc, { timeZone: 'UTC' })
    },
    /** "квітень 2026", "April 2026" */
    month: (value: Date) =>
      value.toLocaleDateString(loc, { month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/\s*р\.$/, ''),
    dateTime: (value: Date) => value.toLocaleString(loc, { timeZone: 'Europe/Kyiv' }),
  }
}

export type Format = ReturnType<typeof createFormat>
