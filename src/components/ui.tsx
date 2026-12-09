import type React from 'react'

/** Серверні UI-примітиви (без стану) */

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold text-slate-900 dark:text-slate-50">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ title, children, className = '', actions }: { title?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
          {actions}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  )
}

export function Stat({
  label,
  value,
  hint,
  info,
  tone = 'neutral',
}: {
  label: string
  value: string
  hint?: string
  /** пояснення показника — з'являється над карткою при наведенні або фокусі */
  info?: string
  /** колір картки: good — бірюза, bad — персик, info — лаванда */
  tone?: 'neutral' | 'good' | 'bad' | 'info'
}) {
  const icon = tone === 'good' ? '▲' : tone === 'bad' ? '▼' : null
  const toneCls = tone === 'good' ? 'text-emerald-700 dark:text-emerald-400' : tone === 'bad' ? 'text-peach-700 dark:text-peach-300' : 'text-slate-400 dark:text-slate-500'
  const surface = {
    neutral: 'card',
    good: 'rounded-lg bg-indigo-50 dark:bg-indigo-500/12',
    bad: 'rounded-lg bg-peach-50 dark:bg-peach-500/12',
    info: 'rounded-lg bg-lilac-50 dark:bg-lilac-500/14',
  }[tone]
  const labelCls = {
    neutral: 'text-slate-600 dark:text-slate-400',
    good: 'text-indigo-700 dark:text-indigo-300',
    bad: 'text-peach-700 dark:text-peach-300',
    info: 'text-lilac-700 dark:text-lilac-300',
  }[tone]
  const tipId = info ? `tip-${label.replace(/[^\p{L}\p{N}]+/gu, '-')}` : undefined
  return (
    <div
      className={`${surface} group relative p-4 ${info ? 'cursor-help outline-none focus-visible:ring-2 focus-visible:ring-indigo-600/40' : ''}`}
      tabIndex={info ? 0 : undefined}
      aria-describedby={tipId}
    >
      {info && (
        <div
          id={tipId}
          role="tooltip"
          className="pointer-events-none invisible absolute bottom-full left-1/2 z-30 mb-2 w-72 max-w-[calc(100vw-2rem)] -translate-x-1/2 translate-y-1 rounded-md bg-slate-900 px-3 py-2 text-xs leading-relaxed text-slate-50 opacity-0 dark:bg-slate-100 dark:text-slate-900 transition duration-150 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:visible group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
        >
          {info}
          <span className="absolute top-full left-1/2 -translate-x-1/2 border-6 border-transparent border-t-slate-900 dark:border-t-slate-100" aria-hidden="true" />
        </div>
      )}
      <div className={`text-sm ${labelCls}`}>
        <span className={info ? 'underline decoration-slate-400 decoration-dotted underline-offset-4 group-hover:decoration-slate-700 dark:decoration-slate-600 dark:group-hover:decoration-slate-300' : ''}>{label}</span>
      </div>
      <div className="font-display mt-1.5 text-2xl font-medium text-slate-900 dark:text-slate-50 tabular-nums">{value}</div>
      {hint && (
        <div className={`mt-1 text-xs ${toneCls}`}>
          {icon && <span aria-hidden="true">{icon} </span>}
          <span className="text-slate-600 dark:text-slate-400">{hint}</span>
        </div>
      )}
    </div>
  )
}

export function Badge({
  children,
  tone = 'slate',
}: {
  children: React.ReactNode
  tone?: 'slate' | 'indigo' | 'green' | 'red' | 'amber' | 'income' | 'expense' | 'investment'
}) {
  const cls = {
    slate: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
    indigo: 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
    green: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
    red: 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400',
    amber: 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300',
    // кольори типів операцій — ті самі, що на графіках
    income: 'bg-indigo-50 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300',
    expense: 'bg-peach-50 text-peach-700 dark:bg-peach-500/15 dark:text-peach-300',
    investment: 'bg-lilac-50 text-lilac-700 dark:bg-lilac-500/15 dark:text-lilac-300',
  }[tone]
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${cls}`}>{children}</span>
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-6 py-12 text-center">
      <p className="font-medium text-slate-800 dark:text-slate-200">{title}</p>
      {children && <div className="mt-2 text-sm text-slate-500 dark:text-slate-400">{children}</div>}
    </div>
  )
}

export function AuthCard({ title, children, footer }: { title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="mx-auto mt-10 w-full max-w-md">
      <div className="card p-6 sm:p-8">
        <h1 className="mb-6 text-2xl font-semibold text-slate-900 dark:text-slate-50">{title}</h1>
        {children}
      </div>
      {footer && <div className="mt-4 text-center text-sm text-slate-600 dark:text-slate-400">{footer}</div>}
    </div>
  )
}
