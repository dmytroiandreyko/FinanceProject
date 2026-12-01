import 'server-only'
import type { DictKey, Vars } from '../i18n/index.ts'
import { translator } from '../i18n/index.ts'
import { createFormat } from '../lib/format.ts'
import { ctx } from './context.ts'

/** Переклад мовою поточного запиту */
export function t(key: DictKey, vars?: Vars): string {
  let locale: 'uk' | 'en' = 'uk'
  try {
    locale = ctx().locale
  } catch {
    /* поза запитом — українська */
  }
  return translator(locale)(key, vars)
}

/** Форматери (числа, дати, відмінки) мовою поточного запиту */
export function fmt() {
  return createFormat(ctx().locale)
}
