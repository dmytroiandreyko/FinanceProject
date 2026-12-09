'use client'

import { createContext, useContext, useMemo } from 'react'
import type { Locale } from '../i18n/index.ts'
import { createFormat } from '../lib/format.ts'

const LocaleCtx = createContext<Locale>('uk')

/** Passes the locale from the server to client components */
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleCtx.Provider value={locale}>{children}</LocaleCtx.Provider>
}

/** Translation and formatters in client components */
export function useI18n() {
  const locale = useContext(LocaleCtx)
  return useMemo(() => createFormat(locale), [locale])
}
