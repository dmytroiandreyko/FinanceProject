export const TYPE_LABELS = {
  INCOME: 'Дохід',
  EXPENSE: 'Витрата',
  INVESTMENT: 'Інвестиція',
} as const

export const PERIODICITY_LABELS = {
  MONTH: 'Місяць',
  QUARTER: 'Квартал',
  YEAR: 'Рік',
} as const

export const ROLE_LABELS = {
  USER: 'Користувач',
  ANALYST: 'Аналітик',
  ADMIN: 'Адміністратор',
} as const

const nf = new Intl.NumberFormat('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function money(value: number, currency = 'UAH'): string {
  const sym = currency === 'UAH' ? '₴' : currency === 'USD' ? '$' : currency === 'EUR' ? '€' : currency
  return `${nf.format(value)} ${sym}`
}

export function num(value: number, digits = 2): string {
  return new Intl.NumberFormat('uk-UA', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
}

export function pct(value: number | null): string {
  return value === null ? '—' : `${num(value)} %`
}

export function date(value: string | Date): string {
  const d = typeof value === 'string' ? new Date(value) : value
  return d.toLocaleDateString('uk-UA', { timeZone: 'UTC' })
}

export function dateTime(value: Date): string {
  return value.toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv' })
}

/** Форми слова: 1 рік, 2 роки, 5 років, 1,5 року */
type Forms = { one: string; few: string; many: string; frac: string }

export const UNITS = {
  year: { one: 'рік', few: 'роки', many: 'років', frac: 'року' },
  MONTH: { one: 'місяць', few: 'місяці', many: 'місяців', frac: 'місяця' },
  QUARTER: { one: 'квартал', few: 'квартали', many: 'кварталів', frac: 'кварталу' },
  YEAR: { one: 'рік', few: 'роки', many: 'років', frac: 'року' },
  period: { one: 'період', few: 'періоди', many: 'періодів', frac: 'періоду' },
} satisfies Record<string, Forms>

export function plural(value: number, forms: Forms): string {
  const rounded = Math.round(value * 100) / 100
  const text = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 }).format(rounded)
  if (!Number.isInteger(rounded)) return `${text} ${forms.frac}`
  const n = Math.abs(rounded) % 100
  const n1 = n % 10
  const word = n > 10 && n < 20 ? forms.many : n1 === 1 ? forms.one : n1 >= 2 && n1 <= 4 ? forms.few : forms.many
  return `${text} ${word}`
}

export function years(value: number | null): string {
  if (value === null) return 'не окупається'
  return plural(value, UNITS.year)
}

export const PERIODICITY_ADVERB = {
  MONTH: 'помісячно',
  QUARTER: 'поквартально',
  YEAR: 'щороку',
} as const

/** Назва валюти в родовому відмінку однини та знахідному: «2,5 гривні на кожну гривню» */
export const CURRENCY_WORDS: Record<string, { gen: string; acc: string }> = {
  UAH: { gen: 'гривні', acc: 'кожну вкладену гривню' },
  USD: { gen: 'долара', acc: 'кожен вкладений долар' },
  EUR: { gen: 'євро', acc: 'кожен вкладений євро' },
}
