'use client'

import { createContext, useContext, useMemo } from 'react'
import type { Locale } from '../i18n/index.ts'
import { createFormat } from '../lib/format.ts'

const LocaleCtx = createContext<Locale>('uk')

/** Передає мову з сервера клієнтським компонентам */
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleCtx.Provider value={locale}>{children}</LocaleCtx.Provider>
}

/** Переклад і форматери в клієнтських компонентах */
export function useI18n() {
  const locale = useContext(LocaleCtx)
  return useMemo(() => createFormat(locale), [locale])
}
