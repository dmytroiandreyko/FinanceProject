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
 * Палітра під теплу «паперову» тему: синій — доходи, теракотовий — витрати,
 * бірюзовий — інвестиції. Перевірено валідатором палітр для обох тем
 * (смуга яскравості, насиченість, розрізнення при дальтонізмі, контраст із фоном).
 * Для темної теми — окремі кроки тих самих відтінків, а не інверсія.
 * Колір закріплений за сутністю, а не за порядком появи.
 */
const PALETTE = {
  light: { income: '#2b6cb0', expense: '#d9622b', investment: '#14967a', grid: '#e2ded4', axis: '#7a756a', zero: '#a29c8f', cursor: '#efece5' },
  dark: { income: '#4189d2', expense: '#db6c35', investment: '#1aa586', grid: '#2e2c28', axis: '#a29c8f', zero: '#5c5850', cursor: '#2e2c28' },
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

const legendFmt = (v: string) => <span className="text-xs text-slate-700 dark:text-slate-300">{v}</span>

/** Вертикальна лінія «сьогодні»: праворуч від неї — запланові (майбутні) періоди */
function TodayLine({ periods, todayIndex, color, text }: { periods: Period[]; todayIndex?: number | null; color: string; text: string }) {
  if (todayIndex === null || todayIndex === undefined || !periods[todayIndex] || todayIndex >= periods.length - 1) return null
  return <ReferenceLine x={periods[todayIndex].label} stroke={color} strokeDasharray="3 3" label={{ value: text, position: 'top', fill: color, fontSize: 11 }} />
}

export function CashFlowChart({ periods, currency, todayIndex }: { periods: Period[]; currency: string; todayIndex?: number | null }) {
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
              <Cell key={p.label} fillOpacity={isPlan(i, todayIndex) ? 0.4 : 1} />
            ))}
          </Bar>
        ))}
        <TodayLine periods={periods} todayIndex={todayIndex} color={C.axis} text={t('chart.today')} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export type SimpleChartRow = { label: string; profit: number; cash: number }

/**
 * Проста аналітика: прибуток за місяць (стовпці; синій — заробили, теракотовий — збиток)
 * і гроші на рахунку наприкінці місяця (лінія, якщо внесено джерела фінансування).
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
  const ink = C === PALETTE.dark ? '#e8e4da' : '#201f1c'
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

export function PaybackChart({ periods, currency, todayIndex }: { periods: Period[]; currency: string; todayIndex?: number | null }) {
  const C = usePalette()
  const { t } = useI18n()
  const { compact } = useNumberFormats()
  const tick = { fill: C.axis, fontSize: 12 }
  const dot = { r: 4, strokeWidth: 2, stroke: C === PALETTE.dark ? '#201f1c' : '#f7f5f0' }
  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={periods} margin={{ top: 20, right: 8, left: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: C.grid }} minTickGap={16} />
        <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => compact.format(v)} width={56} />
        <ReferenceLine y={0} stroke={C.zero} strokeDasharray="4 4" />
        <TodayLine periods={periods} todayIndex={todayIndex} color={C.axis} text={t('chart.today')} />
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

// ---------------------------------------------------------------- аналіз ризиків

export type TornadoRow = { name: string; npvLow: number; npvHigh: number }

/**
 * Tornado-діаграма: для кожного чинника — відхилення NPV від базового значення,
 * якщо чинник зменшився (−Δ) чи збільшився (+Δ). Вісь підписана абсолютним NPV.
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

/** Гістограма розподілу NPV за результатами моделювання Монте-Карло */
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
