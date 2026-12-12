'use client'

import { useSyncExternalStore } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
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
 * Palette for the teal/pastel theme: teal for income, peach for expenses,
 * lilac for investments. Checked with a palette validator for both themes
 * (lightness band, saturation, color-blind distinguishability, contrast with the background).
 * The dark theme uses separate steps of the same hues rather than an inversion.
 * Colors are bound to the entity, not to the order of appearance.
 */
const PALETTE = {
  light: { income: '#2a9d8f', expense: '#e76f51', investment: '#7b61e0', grid: '#e1e6e8', axis: '#6c7b81', zero: '#9aa7ac', cursor: '#eef1f2' },
  dark: { income: '#3cc2b0', expense: '#f08a68', investment: '#9c86f5', grid: '#222c2f', axis: '#9aa7ac', zero: '#536066', cursor: '#222c2f' },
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

/** Current theme, honoring the system setting; light on the server */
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
    <div className="rounded-lg border border-slate-200 bg-surface px-3 py-2 text-xs shadow-md dark:border-slate-700 dark:bg-slate-900">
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

const isPlan = (i: number, todayIndex?: number | null) => todayIndex !== null && todayIndex !== undefined && i > todayIndex

/** Bar opacity: the picked period stays bright, the rest fade; planned periods are lighter */
const barOpacity = (i: number, todayIndex?: number | null, selected?: number | null) =>
  selected !== null && selected !== undefined ? (i === selected ? 1 : 0.25) : isPlan(i, todayIndex) ? 0.4 : 1

/** Marks the picked period on a line chart */
function SelectedLine({ periods, selected, color }: { periods: Period[]; selected?: number | null; color: string }) {
  if (selected === null || selected === undefined || !periods[selected]) return null
  return <ReferenceLine x={periods[selected].label} stroke={color} strokeWidth={2} label={{ value: periods[selected].label, position: 'top', fill: color, fontSize: 11 }} />
}

const legendFmt = (v: string) => <span className="text-xs text-slate-700 dark:text-slate-300">{v}</span>

/** Vertical "today" line: periods to the right of it are planned (future) */
function TodayLine({ periods, todayIndex, color, text }: { periods: Period[]; todayIndex?: number | null; color: string; text: string }) {
  if (todayIndex === null || todayIndex === undefined || !periods[todayIndex] || todayIndex >= periods.length - 1) return null
  return <ReferenceLine x={periods[todayIndex].label} stroke={color} strokeDasharray="3 3" label={{ value: text, position: 'top', fill: color, fontSize: 11 }} />
}

export function CashFlowChart({
  periods,
  currency,
  todayIndex,
  selected,
}: {
  periods: Period[]
  currency: string
  todayIndex?: number | null
  selected?: number | null
}) {
  const C = usePalette()
  const { t } = useI18n()
  const { compact } = useNumberFormats()
  const tick = { fill: C.axis, fontSize: 12 }
  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={periods} margin={{ top: 20, right: 8, left: 8, bottom: 0 }} barGap={2} barCategoryGap="20%">
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: C.grid }} minTickGap={16} />
        <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => compact.format(v)} width={56} />
        <Tooltip cursor={{ fill: C.cursor }} content={<TooltipBox currency={currency} />} />
        <Legend formatter={legendFmt} iconType="circle" iconSize={8} />
        {(['income', 'expense', 'investment'] as const).map((k) => (
          <Bar key={k} dataKey={k} name={t(`col.${k}`)} fill={C[k]} radius={[4, 4, 0, 0]} maxBarSize={18}>
            {periods.map((p, i) => (
              <Cell key={p.label} fillOpacity={barOpacity(i, todayIndex, selected)} />
            ))}
          </Bar>
        ))}
        <TodayLine periods={periods} todayIndex={todayIndex} color={C.axis} text={t('chart.today')} />
        <SelectedLine periods={periods} selected={selected} color={C.income} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export type SimpleChartRow = { label: string; profit: number; cash: number }

/**
 * Simple analytics: monthly profit (bars; teal for profit, peach for loss)
 * and cash on hand at month end (line, shown if funding sources were entered).
 */
export function SimpleChart({
  rows,
  currency,
  showCash,
  todayIndex,
}: {
  rows: SimpleChartRow[]
  currency: string
  showCash: boolean
  todayIndex: number | null
}) {
  const C = usePalette()
  const { t } = useI18n()
  const { compact } = useNumberFormats()
  const tick = { fill: C.axis, fontSize: 12 }
  const ink = C === PALETTE.dark ? '#e1e6e8' : '#182123'
  const today = todayIndex !== null && todayIndex < rows.length - 1 ? rows[todayIndex]?.label : undefined
  return (
    <ResponsiveContainer width="100%" height={320}>
      <ComposedChart data={rows} margin={{ top: 20, right: 8, left: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: C.grid }} minTickGap={16} />
        <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => compact.format(v)} width={56} />
        <ReferenceLine y={0} stroke={C.zero} />
        {today && (
          <ReferenceLine x={today} stroke={C.axis} strokeDasharray="3 3" label={{ value: t('chart.today'), position: 'top', fill: C.axis, fontSize: 11 }} />
        )}
        <Tooltip cursor={{ fill: C.cursor }} content={<TooltipBox currency={currency} />} />
        <Legend formatter={legendFmt} iconType="circle" iconSize={8} />
        <Bar dataKey="profit" name={t('simple.chart.profit')} fill={C.income} radius={[3, 3, 0, 0]} maxBarSize={22}>
          {rows.map((r, i) => (
            <Cell key={r.label} fill={r.profit < 0 ? C.expense : C.income} fillOpacity={isPlan(i, todayIndex) ? 0.45 : 1} />
          ))}
        </Bar>
        {showCash && <Line type="monotone" dataKey="cash" name={t('simple.chart.cash')} stroke={ink} strokeWidth={2} dot={false} />}
      </ComposedChart>
    </ResponsiveContainer>
  )
}

export function PaybackChart({
  periods,
  currency,
  todayIndex,
  selected,
}: {
  periods: Period[]
  currency: string
  todayIndex?: number | null
  selected?: number | null
}) {
  const C = usePalette()
  const { t } = useI18n()
  const { compact } = useNumberFormats()
  const tick = { fill: C.axis, fontSize: 12 }
  const dot = { r: 4, strokeWidth: 2, stroke: C === PALETTE.dark ? '#182123' : '#ffffff' }
  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={periods} margin={{ top: 20, right: 8, left: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: C.grid }} minTickGap={16} />
        <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => compact.format(v)} width={56} />
        <ReferenceLine y={0} stroke={C.zero} strokeDasharray="4 4" />
        <TodayLine periods={periods} todayIndex={todayIndex} color={C.axis} text={t('chart.today')} />
        <SelectedLine periods={periods} selected={selected} color={C.income} />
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

// ---------------------------------------------------------------- risk analysis

export type TornadoRow = { name: string; npvLow: number; npvHigh: number }

/**
 * Tornado chart: for each factor, the NPV deviation from the base value
 * when the factor decreases (−Δ) or increases (+Δ). The axis is labeled with absolute NPV.
 */
export function TornadoChart({ rows, baseNpv, delta, currency }: { rows: TornadoRow[]; baseNpv: number; delta: number; currency: string }) {
  const C = usePalette()
  const { t } = useI18n()
  const { compact, nf } = useNumberFormats()
  const tick = { fill: C.axis, fontSize: 12 }
  const lowName = `${t('risk.sens.decrease')} ${delta} %`
  const highName = `${t('risk.sens.increase')} ${delta} %`
  const data = rows.map((r) => ({ ...r, low: r.npvLow - baseNpv, high: r.npvHigh - baseNpv }))
  return (
    <ResponsiveContainer width="100%" height={rows.length * 52 + 70}>
      <BarChart data={data} layout="vertical" stackOffset="sign" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke={C.grid} />
        <XAxis type="number" tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => compact.format(baseNpv + v)} />
        <YAxis type="category" dataKey="name" tick={tick} tickLine={false} axisLine={false} width={150} />
        <ReferenceLine x={0} stroke={C.zero} strokeDasharray="4 4" />
        <Tooltip
          cursor={{ fill: C.cursor }}
          content={({ active, payload }) => {
            const row = payload?.[0]?.payload as (typeof data)[number] | undefined
            if (!active || !row) return null
            return (
              <div className="rounded-lg border border-slate-200 bg-surface px-3 py-2 text-xs shadow-md dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-1 font-medium text-slate-900 dark:text-slate-100">{row.name}</div>
                {[
                  [lowName, row.npvLow, C.expense],
                  [highName, row.npvHigh, C.income],
                ].map(([name, v, color]) => (
                  <div key={name as string} className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <span className="inline-block h-2 w-2 rounded-full" style={{ background: color as string }} />
                    <span>{name}: NPV</span>
                    <span className="ml-auto pl-3 font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {nf.format(v as number)} {currency}
                    </span>
                  </div>
                ))}
                <div className="mt-1 text-slate-500 dark:text-slate-400">
                  {t('risk.sens.baseNpv')}: {nf.format(baseNpv)} {currency}
                </div>
              </div>
            )
          }}
        />
        <Legend formatter={legendFmt} iconType="circle" iconSize={8} />
        <Bar dataKey="low" name={lowName} stackId="npv" fill={C.expense} radius={4} maxBarSize={22} />
        <Bar dataKey="high" name={highName} stackId="npv" fill={C.income} radius={4} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Histogram of the NPV distribution from the Monte Carlo simulation */
export function NpvHistogram({ bins, total, currency }: { bins: { x0: number; x1: number; count: number }[]; total: number; currency: string }) {
  const C = usePalette()
  const { t } = useI18n()
  const { compact, nf } = useNumberFormats()
  const tick = { fill: C.axis, fontSize: 12 }
  const data = bins.map((b) => ({ ...b, label: compact.format((b.x0 + b.x1) / 2), negative: b.x1 <= 0 }))
  const color = (neg: boolean) => (neg ? C.expense : C.income)
  return (
    <>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: C.grid }} minTickGap={24} />
          <YAxis tick={tick} tickLine={false} axisLine={false} width={48} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: C.cursor }}
            content={({ active, payload }) => {
              const b = payload?.[0]?.payload as (typeof data)[number] | undefined
              if (!active || !b) return null
              return (
                <div className="rounded-lg border border-slate-200 bg-surface px-3 py-2 text-xs shadow-md dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-1 font-medium text-slate-900 dark:text-slate-100">
                    NPV {nf.format(b.x0)} … {nf.format(b.x1)} {currency}
                  </div>
                  <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <span className="inline-block h-2 w-2 rounded-full" style={{ background: color(b.negative) }} />
                    {t('risk.mc.binCount', { n: b.count, share: ((b.count / total) * 100).toFixed(1) })}
                  </div>
                </div>
              )
            }}
          />
          <Bar dataKey="count" radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {data.map((b, i) => (
              <Cell key={i} fill={color(b.negative)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-slate-700 dark:text-slate-300">
        {[
          [true, t('risk.mc.legendNeg')],
          [false, t('risk.mc.legendPos')],
        ].map(([neg, label]) => (
          <span key={String(neg)} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: color(neg as boolean) }} />
            {label}
          </span>
        ))}
      </div>
    </>
  )
}

/** Admin overview: new registrations per week (counts only, no financial data) */
export function WeeklyCountChart({ rows, name }: { rows: { label: string; count: number }[]; name: string }) {
  const C = usePalette()
  const tick = { fill: C.axis, fontSize: 12 }
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={rows} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: C.grid }} minTickGap={12} />
        <YAxis tick={tick} tickLine={false} axisLine={false} allowDecimals={false} width={32} />
        <Tooltip cursor={{ fill: C.cursor }} />
        <Bar dataKey="count" name={name} fill={C.income} radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Plan vs fact: planned profit (pale) next to the actual profit for each month */
export function PlanFactChart({ rows, currency }: { rows: { label: string; plan: number; fact: number }[]; currency: string }) {
  const C = usePalette()
  const { t } = useI18n()
  const { compact } = useNumberFormats()
  const tick = { fill: C.axis, fontSize: 12 }
  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={rows} margin={{ top: 20, right: 8, left: 8, bottom: 0 }} barGap={2} barCategoryGap="20%">
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: C.grid }} minTickGap={16} />
        <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => compact.format(v)} width={56} />
        <ReferenceLine y={0} stroke={C.zero} />
        <Tooltip cursor={{ fill: C.cursor }} content={<TooltipBox currency={currency} />} />
        <Legend formatter={legendFmt} iconType="circle" iconSize={8} />
        <Bar dataKey="plan" name={t('plan.chart.plan')} fill={C.zero} radius={[4, 4, 0, 0]} maxBarSize={18} />
        <Bar dataKey="fact" name={t('plan.chart.fact')} fill={C.income} radius={[4, 4, 0, 0]} maxBarSize={18}>
          {rows.map((r) => (
            <Cell key={r.label} fill={r.fact < r.plan ? C.expense : C.income} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
