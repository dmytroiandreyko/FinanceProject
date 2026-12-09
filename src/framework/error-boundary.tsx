'use client'

import React from 'react'
import { translator } from '../i18n/index.ts'

export function GlobalErrorBoundary(props: { children?: React.ReactNode }) {
  return <ErrorBoundary>{props.children}</ErrorBoundary>
}

class ErrorBoundary extends React.Component<{ children?: React.ReactNode }> {
  state: { error?: Error | null } = {}

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    const error = this.state.error
    if (!error) return this.props.children
    // the error boundary sits above the locale provider, so locale and theme come from the document
    const locale = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'uk'
    const theme = typeof document !== 'undefined' ? document.documentElement.dataset.theme : undefined
    const t = translator(locale)
    return (
      <html lang={locale} data-theme={theme}>
        <body className="flex min-h-screen flex-col items-center justify-center gap-4 bg-page font-sans text-slate-800 dark:bg-slate-950 dark:text-slate-200">
          <h1 className="text-xl font-semibold">{t('common.unexpected')}</h1>
          {import.meta.env.DEV && <pre className="max-w-xl text-sm whitespace-pre-wrap text-red-700 dark:text-red-400">{error.message}</pre>}
          <button
            className="rounded-lg bg-indigo-600 px-4 py-2 text-white"
            onClick={() => React.startTransition(() => this.setState({ error: null }))}
          >
            {t('common.retry')}
          </button>
        </body>
      </html>
    )
  }
}
