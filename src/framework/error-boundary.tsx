'use client'

import React from 'react'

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
    return (
      <html lang="uk">
        <body className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 font-sans text-slate-800">
          <h1 className="text-xl font-semibold">Сталася неочікувана помилка</h1>
          {import.meta.env.DEV && <pre className="max-w-xl whitespace-pre-wrap text-sm text-red-700">{error.message}</pre>}
          <button
            className="rounded-lg bg-indigo-600 px-4 py-2 text-white"
            onClick={() => React.startTransition(() => this.setState({ error: null }))}
          >
            Спробувати ще раз
          </button>
        </body>
      </html>
    )
  }
}
