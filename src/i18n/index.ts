import { en } from './en.ts'
import { uk, type DictKey } from './uk.ts'

export type { DictKey }
export type Locale = 'uk' | 'en'
export const LOCALES: Locale[] = ['uk', 'en']
export const DEFAULT_LOCALE: Locale = 'uk'
export const LOCALE_NAMES: Record<Locale, string> = { uk: 'Українська', en: 'English' }

const DICTS: Record<Locale, Record<DictKey, string>> = { uk, en }

export type Vars = Record<string, string | number>
export type T = (key: DictKey, vars?: Vars) => string

export function isLocale(v: unknown): v is Locale {
  return v === 'uk' || v === 'en'
}

export function isDictKey(v: string): v is DictKey {
  return v in uk
}

export function translator(locale: Locale): T {
  const dict = DICTS[locale]
  return (key, vars) => {
    let s = dict[key] ?? uk[key] ?? key
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
    return s
  }
}

/** Мова з cookie, інакше — з заголовка Accept-Language */
export function detectLocale(cookieValue: string | undefined, acceptLanguage: string | null): Locale {
  if (isLocale(cookieValue)) return cookieValue
  const first = acceptLanguage?.split(',')[0]?.trim().toLowerCase() ?? ''
  return first.startsWith('en') ? 'en' : DEFAULT_LOCALE
}

export const intlLocale = (l: Locale) => (l === 'en' ? 'en-GB' : 'uk-UA')
