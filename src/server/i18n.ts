import 'server-only'
import type { DictKey, Vars } from '../i18n/index.ts'
import { translator } from '../i18n/index.ts'
import { createFormat } from '../lib/format.ts'
import { ctx } from './context.ts'

/** Translation in the current request locale */
export function t(key: DictKey, vars?: Vars): string {
  let locale: 'uk' | 'en' = 'uk'
  try {
    locale = ctx().locale
  } catch {
    /* outside a request: Ukrainian */
  }
  return translator(locale)(key, vars)
}

/** Formatters (numbers, dates, plural forms) in the current request locale */
export function fmt() {
  return createFormat(ctx().locale)
}
