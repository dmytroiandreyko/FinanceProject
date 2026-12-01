'use client'

import { useSyncExternalStore } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { intlLocale } from '../i18n/index.ts'
import { useI18n } from './i18n.tsx'

/**
 * Палітра: перші три слоти валідованої категоріальної палітри
 * (проходять перевірку на розрізнення при дальтонізмі для всіх пар).
 * Для темної теми — темні кроки тих самих відтінків, а не інверсія.
 * Колір закріплений за сутністю, а не за порядком появи.
 */
const PALETTE = {
  light: { income: '#257de0', expense: '#f47230', investment: '#00b894', grid: '#e2e8f0', axis: '#64748b', zero: '#94a3b8', cursor: '#f1f5f9' },
  dark: { income: '#338ced', expense: '#e76624', investment: '#00a888', grid: '#1e293b', axis: '#94a3b8', zero: '#475569', cursor: '#1e293b' },
}

function subscribeTheme(cb: () => void) {
  const mo = new MutationObserver(cb)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  mq.addEventListener('change', cb)
  return () => {
    mo.disconnect()
    mq.removeEventListener('change', cb)
  }
}

function isDarkNow() {
  const theme = document.documentElement.dataset.theme
  return theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
}

/** Поточна тема з урахуванням системного налаштування; на сервері — світла */
function usePalette() {
  const dark = useSyncExternalStore(subscribeTheme, isDarkNow, () => false)
  return dark ? PALETTE.dark : PALETTE.light
}

function useNumberFormats() {
  const { locale } = useI18n()
  const loc = intlLocale(locale)
  return {
    nf: new Intl.NumberFormat(loc, { maximumFractionDigits: 0 }),
    compact: new Intl.NumberFormat(loc, { notation: 'compact', maximumFractionDigits: 1 }),
  }
}

type Period = {
  label: string
  income: number
  expense: number
  investment: number
  cumulative: number
  cumulativeDiscounted: number
}

function TooltipBox({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean
  payload?: { name: string; value: number; color: string }[]
  label?: string
  currency: string
}) {
  const { nf } = useNumberFormats()
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md dark:border-slate-700 dark:bg-slate-900">
      <div className="mb-1 font-medium text-slate-900 dark:text-slate-100">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span>{p.name}:</span>
          <span className="ml-auto pl-3 font-medium tabular-nums text-slate-900 dark:text-slate-100">
            {nf.format(p.value)} {currency}
          </span>
        </div>
      ))}
    </div>
  )
}

const legendFmt = (v: string) => <span className="text-xs text-slate-700 dark:text-slate-300">{v}</span>

export function CashFlowChart({ periods, currency }: { periods: Period[]; currency: string }) {
  const C = usePalette()
  const { t } = useI18n()
  const { compact } = useNumberFormats()
  const tick = { fill: C.axis, fontSize: 12 }
  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={periods} margin={{ top: 8, right: 8, left: 8, bottom: 0 }} barGap={2} barCategoryGap="20%">
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: C.grid }} minTickGap={16} />
        <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => compact.format(v)} width={56} />
        <Tooltip cursor={{ fill: C.cursor }} content={<TooltipBox currency={currency} />} />
        <Legend formatter={legendFmt} iconType="circle" iconSize={8} />
        <Bar dataKey="income" name={t('col.income')} fill={C.income} radius={[4, 4, 0, 0]} maxBarSize={18} />
        <Bar dataKey="expense" name={t('col.expense')} fill={C.expense} radius={[4, 4, 0, 0]} maxBarSize={18} />
        <Bar dataKey="investment" name={t('col.investment')} fill={C.investment} radius={[4, 4, 0, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function PaybackChart({ periods, currency }: { periods: Period[]; currency: string }) {
  const C = usePalette()
  const { t } = useI18n()
  const { compact } = useNumberFormats()
  const tick = { fill: C.axis, fontSize: 12 }
  const dot = { r: 4, strokeWidth: 2, stroke: C === PALETTE.dark ? '#0f172a' : '#fff' }
  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={periods} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: C.grid }} minTickGap={16} />
        <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => compact.format(v)} width={56} />
        <ReferenceLine y={0} stroke={C.zero} strokeDasharray="4 4" />
        <Tooltip content={<TooltipBox currency={currency} />} />
        <Legend formatter={legendFmt} iconType="plainline" />
        <Line type="monotone" dataKey="cumulative" name={t('chart.cumulative')} stroke={C.income} strokeWidth={2} dot={false} activeDot={dot} />
        <Line
          type="monotone"
          dataKey="cumulativeDiscounted"
          name={t('chart.cumulativeDiscounted')}
          stroke={C.expense}
          strokeWidth={2}
          dot={false}
          activeDot={dot}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}

export function CategoryChart({
  data,
  currency,
  kind,
}: {
  data: { name: string; total: number }[]
  currency: string
  kind: 'income' | 'expense' | 'investment'
}) {
  const C = usePalette()
  const { t } = useI18n()
  const { compact } = useNumberFormats()
  const tick = { fill: C.axis, fontSize: 12 }
  if (data.length === 0) return <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t('common.noData')}</p>
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, data.length * 36 + 24)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke={C.grid} />
        <XAxis type="number" tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => compact.format(v)} />
        <YAxis type="category" dataKey="name" tick={tick} tickLine={false} axisLine={false} width={150} />
        <Tooltip cursor={{ fill: C.cursor }} content={<TooltipBox currency={currency} />} />
        <Bar dataKey="total" name={t('common.amount')} fill={C[kind]} radius={[0, 4, 4, 0]} maxBarSize={20} />
      </BarChart>
    </ResponsiveContainer>
  )
}
