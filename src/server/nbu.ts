import 'server-only'

/**
 * Integration with the National Bank of Ukraine's open API.
 * Rates are cached in memory to avoid overloading the API.
 */

export type CurrencyCode = 'UAH' | 'USD' | 'EUR'

const BASE = () => process.env.NBU_API_URL || 'https://bank.gov.ua/NBUStatService/v1/statdirectory'
const cache = new Map<string, { value: number; at: number }>()
const TTL = 6 * 60 * 60 * 1000

const yyyymmdd = (d: Date) =>
  `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw new Error(`NBU API ${res.status}`)
  return res.json()
}

/** UAH rate for 1 unit of a currency on a date (NBU data) */
export async function getUahRate(currency: CurrencyCode, date: Date): Promise<number> {
  if (currency === 'UAH') return 1
  // future dates → today's rate
  const today = new Date()
  const d = date > today ? today : date
  const key = `${currency}:${yyyymmdd(d)}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) return hit.value
  const data = (await fetchJson(`${BASE()}/exchange?valcode=${currency}&date=${yyyymmdd(d)}&json`)) as {
    rate: number
  }[]
  const rate = data?.[0]?.rate
  if (typeof rate !== 'number') throw new Error('NBU API: курс не знайдено')
  cache.set(key, { value: rate, at: Date.now() })
  return rate
}

/** Conversion rate from the operation currency to the project currency */
export async function getCrossRate(from: CurrencyCode, to: CurrencyCode, date: Date): Promise<number> {
  if (from === to) return 1
  const [a, b] = await Promise.all([getUahRate(from, date), getUahRate(to, date)])
  return a / b
}

/** Current rates of the main currencies for the dashboard */
export async function getCurrentRates(): Promise<{ cc: string; rate: number; date: string }[] | null> {
  try {
    const data = (await fetchJson(`${BASE()}/exchange?json`)) as { cc: string; rate: number; exchangedate: string }[]
    return data
      .filter((r) => ['USD', 'EUR'].includes(r.cc))
      .map((r) => ({ cc: r.cc, rate: r.rate, date: r.exchangedate }))
  } catch {
    return null
  }
}

/**
 * NBU key policy rate, % per year, used as the suggested discount rate
 * for new projects. Falls back to the configured value if the API is unavailable.
 */
export async function getDiscountRate(): Promise<{ value: number; source: 'nbu' | 'config' }> {
  const fallback = { value: Number(process.env.NBU_DEFAULT_DISCOUNT_RATE || 15.5), source: 'config' as const }
  const url = process.env.NBU_DISCOUNT_RATE_URL
  if (!url) return fallback
  const hit = cache.get('discount')
  if (hit && Date.now() - hit.at < TTL) return { value: hit.value, source: 'nbu' }
  try {
    const data = (await fetchJson(url)) as Record<string, unknown>[]
    const last = Array.isArray(data) ? data[data.length - 1] : null
    const value = Number(last?.value ?? last?.rate)
    if (!Number.isFinite(value)) return fallback
    cache.set('discount', { value, at: Date.now() })
    return { value, source: 'nbu' }
  } catch {
    return fallback
  }
}
