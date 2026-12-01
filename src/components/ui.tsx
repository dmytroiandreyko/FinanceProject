import type React from 'react'

/** Серверні UI-примітиви (без стану) */

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ title, children, className = '', actions }: { title?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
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
  tone?: 'neutral' | 'good' | 'bad'
}) {
  const icon = tone === 'good' ? '▲' : tone === 'bad' ? '▼' : null
  const toneCls = tone === 'good' ? 'text-emerald-700' : tone === 'bad' ? 'text-red-700' : 'text-slate-400'
  const tipId = info ? `tip-${label.replace(/[^\p{L}\p{N}]+/gu, '-')}` : undefined
  return (
    <div
      className={`card group relative p-4 ${info ? 'cursor-help outline-none focus-visible:ring-3 focus-visible:ring-indigo-200' : ''}`}
      tabIndex={info ? 0 : undefined}
      aria-describedby={tipId}
    >
      {info && (
        <div
          id={tipId}
          role="tooltip"
          className="pointer-events-none invisible absolute bottom-full left-1/2 z-30 mb-2 w-72 max-w-[calc(100vw-2rem)] -translate-x-1/2 translate-y-1 rounded-lg bg-slate-900 px-3 py-2 text-xs leading-relaxed text-white opacity-0 shadow-lg transition duration-150 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:visible group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
        >
          {info}
          <span className="absolute top-full left-1/2 -translate-x-1/2 border-6 border-transparent border-t-slate-900" aria-hidden="true" />
        </div>
      )}
      <div className="flex items-center gap-1.5 text-xs font-medium tracking-wide text-slate-500 uppercase">
        {label}
        {info && (
          <span className="grid h-4 w-4 place-items-center rounded-full border border-slate-300 text-[10px] leading-none text-slate-400 normal-case group-hover:border-indigo-400 group-hover:text-indigo-600" aria-hidden="true">
            ?
          </span>
        )}
      </div>
      <div className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">{value}</div>
      {hint && (
        <div className={`mt-1 text-xs ${toneCls}`}>
          {icon && <span aria-hidden="true">{icon} </span>}
          <span className="text-slate-500">{hint}</span>
        </div>
      )}
    </div>
  )
}

export function Badge({ children, tone = 'slate' }: { children: React.ReactNode; tone?: 'slate' | 'indigo' | 'green' | 'red' | 'amber' }) {
  const cls = {
    slate: 'bg-slate-100 text-slate-700',
    indigo: 'bg-indigo-50 text-indigo-700',
    green: 'bg-emerald-50 text-emerald-700',
    red: 'bg-red-50 text-red-700',
    amber: 'bg-amber-50 text-amber-800',
  }[tone]
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{children}</span>
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <p className="font-medium text-slate-800">{title}</p>
      {children && <div className="mt-2 text-sm text-slate-500">{children}</div>}
    </div>
  )
}

export function AuthCard({ title, children, footer }: { title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="mx-auto mt-10 w-full max-w-md">
      <div className="card p-6 sm:p-8">
        <h1 className="mb-6 text-xl font-semibold text-slate-900">{title}</h1>
        {children}
      </div>
      {footer && <div className="mt-4 text-center text-sm text-slate-600">{footer}</div>}
    </div>
  )
}
