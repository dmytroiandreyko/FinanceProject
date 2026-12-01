'use client'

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

/**
 * Палітра: перші три слоти валідованої категоріальної палітри
 * (проходять перевірку на розрізнення при дальтонізмі для всіх пар).
 * Колір закріплений за сутністю, а не за порядком появи.
 */
const C = {
  income: '#257de0',
  expense: '#f47230',
  investment: '#00b894',
  grid: '#e2e8f0',
  axis: '#64748b',
  zero: '#94a3b8',
}

const nf = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat('uk-UA', { notation: 'compact', maximumFractionDigits: 1 })
const tick = { fill: C.axis, fontSize: 12 }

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
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <div className="mb-1 font-medium text-slate-900">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-slate-700">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span>{p.name}:</span>
          <span className="ml-auto pl-3 font-medium tabular-nums text-slate-900">
            {nf.format(p.value)} {currency}
          </span>
        </div>
      ))}
    </div>
  )
}

const legendFmt = (v: string) => <span className="text-xs text-slate-700">{v}</span>

export function CashFlowChart({ periods, currency }: { periods: Period[]; currency: string }) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={periods} margin={{ top: 8, right: 8, left: 8, bottom: 0 }} barGap={2} barCategoryGap="20%">
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: C.grid }} minTickGap={16} />
        <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => compact.format(v)} width={56} />
        <Tooltip cursor={{ fill: '#f1f5f9' }} content={<TooltipBox currency={currency} />} />
        <Legend formatter={legendFmt} iconType="circle" iconSize={8} />
        <Bar dataKey="income" name="Доходи" fill={C.income} radius={[4, 4, 0, 0]} maxBarSize={18} />
        <Bar dataKey="expense" name="Витрати" fill={C.expense} radius={[4, 4, 0, 0]} maxBarSize={18} />
        <Bar dataKey="investment" name="Інвестиції" fill={C.investment} radius={[4, 4, 0, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function PaybackChart({ periods, currency }: { periods: Period[]; currency: string }) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={periods} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: C.grid }} minTickGap={16} />
        <YAxis tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => compact.format(v)} width={56} />
        <ReferenceLine y={0} stroke={C.zero} strokeDasharray="4 4" />
        <Tooltip content={<TooltipBox currency={currency} />} />
        <Legend formatter={legendFmt} iconType="plainline" />
        <Line
          type="monotone"
          dataKey="cumulative"
          name="Накопичений потік"
          stroke={C.income}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }}
        />
        <Line
          type="monotone"
          dataKey="cumulativeDiscounted"
          name="Накопичений дисконтований потік"
          stroke={C.expense}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }}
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
  if (data.length === 0) return <p className="py-8 text-center text-sm text-slate-500">Немає даних</p>
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, data.length * 36 + 24)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke={C.grid} />
        <XAxis type="number" tick={tick} tickLine={false} axisLine={false} tickFormatter={(v) => compact.format(v)} />
        <YAxis type="category" dataKey="name" tick={tick} tickLine={false} axisLine={false} width={150} />
        <Tooltip cursor={{ fill: '#f1f5f9' }} content={<TooltipBox currency={currency} />} />
        <Bar dataKey="total" name="Сума" fill={C[kind]} radius={[0, 4, 4, 0]} maxBarSize={20} />
      </BarChart>
    </ResponsiveContainer>
  )
}
