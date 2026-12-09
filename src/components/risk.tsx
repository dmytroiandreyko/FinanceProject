'use client'

import { useMemo, useState } from 'react'
import type { DictKey } from '../i18n/index.ts'
import type { Periodicity } from '../lib/finance.ts'
import {
  evaluate,
  monteCarlo,
  scenarioAnalysis,
  sensitivity,
  seriesFromPeriods,
  type Adjustment,
  type Factor,
  type Scenario,
} from '../lib/risk.ts'
import { NpvHistogram, TornadoChart } from './charts.tsx'
import { useI18n } from './i18n.tsx'
import { Card, Stat } from './ui.tsx'

const muted = 'text-slate-500 dark:text-slate-400'

type PeriodInput = { income: number; expense: number; investment: number }

/** Числове поле з локальним рядковим станом (щоб можна було ввести «-» чи «1,») */
function NumInput({
  value,
  onChange,
  label,
  step = 1,
  min,
  max,
  suffix,
}: {
  value: number
  onChange: (v: number) => void
  label: string
  step?: number
  min?: number
  max?: number
  suffix?: string
}) {
  const [text, setText] = useState(String(value))
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <span className="relative block">
        <input
          type="number"
          inputMode="decimal"
          className={`input py-1.5 text-right tabular-nums ${suffix ? 'pr-9' : ''}`}
          value={text}
          step={step}
          min={min}
          max={max}
          aria-label={label}
          onChange={(e) => {
            setText(e.target.value)
            const v = Number(e.target.value.replace(',', '.'))
            if (e.target.value.trim() !== '' && Number.isFinite(v)) onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)))
          }}
        />
        {suffix && <span className={`pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs ${muted}`}>{suffix}</span>}
      </span>
    </label>
  )
}

function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full border border-slate-300 bg-surface p-0.5 dark:border-slate-700 dark:bg-slate-900">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`rounded-full px-3 py-1 text-sm font-medium transition ${
            o.value === value
              ? 'bg-indigo-600 text-white dark:bg-indigo-400 dark:text-slate-950'
              : 'text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const DEFAULT_SCENARIOS: Scenario[] = [
  { key: 'pessimistic', probability: 25, adj: { income: -20, expense: 10, investment: 10, rate: 2 } },
  { key: 'base', probability: 50, adj: { income: 0, expense: 0, investment: 0, rate: 0 } },
  { key: 'optimistic', probability: 25, adj: { income: 15, expense: -5, investment: 0, rate: -1 } },
]

const ADJ_FIELDS: { key: keyof Adjustment; label: DictKey }[] = [
  { key: 'income', label: 'risk.factor.income' },
  { key: 'expense', label: 'risk.factor.expense' },
  { key: 'investment', label: 'risk.factor.investment' },
  { key: 'rate', label: 'risk.scen.rateDelta' },
]

export function RiskPanel({
  periods,
  discountRate,
  periodicity,
  currency,
}: {
  periods: PeriodInput[]
  discountRate: number
  periodicity: Periodicity
  currency: string
}) {
  const f = useI18n()
  const { t } = f
  const base = useMemo(() => seriesFromPeriods(periods), [periods])
  const baseMetrics = useMemo(() => evaluate(base, discountRate, periodicity), [base, discountRate, periodicity])
  const factorName = (k: Factor) => t(`risk.factor.${k}`)

  // ---- сценарії
  const [scenarios, setScenarios] = useState(DEFAULT_SCENARIOS)
  const scen = useMemo(() => scenarioAnalysis(base, discountRate, periodicity, scenarios), [base, discountRate, periodicity, scenarios])
  const setAdj = (i: number, key: keyof Adjustment, v: number) =>
    setScenarios((s) => s.map((x, j) => (j === i ? { ...x, adj: { ...x.adj, [key]: v } } : x)))
  const setProb = (i: number, v: number) => setScenarios((s) => s.map((x, j) => (j === i ? { ...x, probability: v } : x)))

  // ---- чутливість
  const [delta, setDelta] = useState(20)
  const sens = useMemo(() => sensitivity(base, discountRate, periodicity, delta), [base, discountRate, periodicity, delta])

  // ---- Монте-Карло
  const [mcp, setMcp] = useState({ iterations: 5000, sdIncome: 15, sdExpense: 10, sdInvestment: 10, sdRate: 2, seed: 20261201 })
  const mc = useMemo(() => monteCarlo(base, discountRate, periodicity, mcp), [base, discountRate, periodicity, mcp])
  const mcTone = mc.probPositive >= 80 ? 'good' : mc.probPositive < 50 ? 'bad' : 'neutral'

  const npvTone = (v: number) => (v >= 0 ? '' : 'text-red-700 dark:text-red-400')
  const signed = (v: number) => `${v > 0 ? '+' : ''}${f.num(v)}`

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-sm text-slate-600 dark:text-slate-400">{t('risk.intro', { npv: f.money(baseMetrics.npv, currency) })}</p>

      {/* ------------------------------------------------ сценарії */}
      <Card title={t('risk.scen.title')}>
        <p className={`mb-4 text-sm ${muted}`}>{t('risk.scen.text')}</p>
        <div className="-mx-5 overflow-x-auto">
          <table className="table tabular-nums">
            <thead>
              <tr>
                <th className="min-w-48">{t('risk.scen.param')}</th>
                {scenarios.map((s) => (
                  <th key={s.key} className="min-w-36 text-right">
                    {t(`risk.scen.${s.key}` as DictKey)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ADJ_FIELDS.map((fld) => (
                <tr key={fld.key}>
                  <td>{t(fld.label)}</td>
                  {scenarios.map((s, i) => (
                    <td key={s.key}>
                      <NumInput
                        label={`${t(fld.label)} — ${t(`risk.scen.${s.key}` as DictKey)}`}
                        value={s.adj[fld.key]}
                        step={fld.key === 'rate' ? 0.5 : 5}
                        min={fld.key === 'rate' ? -50 : -100}
                        max={fld.key === 'rate' ? 100 : 500}
                        suffix="%"
                        onChange={(v) => setAdj(i, fld.key, v)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td>{t('risk.scen.probability')}</td>
                {scenarios.map((s, i) => (
                  <td key={s.key}>
                    <NumInput
                      label={`${t('risk.scen.probability')} — ${t(`risk.scen.${s.key}` as DictKey)}`}
                      value={s.probability}
                      step={5}
                      min={0}
                      max={100}
                      suffix="%"
                      onChange={(v) => setProb(i, v)}
                    />
                  </td>
                ))}
              </tr>
              <tr>
                <td>
                  <div className="font-medium">NPV</div>
                  <div className={`max-w-64 text-xs leading-snug ${muted}`}>{t('home.m.NPV')}</div>
                </td>
                {scen.rows.map((r) => (
                  <td key={r.key} className={`text-right font-semibold ${npvTone(r.metrics.npv)}`}>
                    {f.money(r.metrics.npv, currency)}
                  </td>
                ))}
              </tr>
              <tr>
                <td>
                  <div>IRR</div>
                  <div className={`max-w-64 text-xs leading-snug ${muted}`}>{t('home.m.IRR')}</div>
                </td>
                {scen.rows.map((r) => (
                  <td key={r.key} className="text-right">
                    {f.pct(r.metrics.irr)}
                  </td>
                ))}
              </tr>
              <tr>
                <td>
                  <div>PI</div>
                  <div className={`max-w-64 text-xs leading-snug ${muted}`}>{t('home.m.PI')}</div>
                </td>
                {scen.rows.map((r) => (
                  <td key={r.key} className="text-right">
                    {r.metrics.pi === null ? '—' : f.num(r.metrics.pi, 3)}
                  </td>
                ))}
              </tr>
              <tr>
                <td>
                  <div>DPP</div>
                  <div className={`max-w-64 text-xs leading-snug ${muted}`}>{t('home.m.DPP')}</div>
                </td>
                {scen.rows.map((r) => (
                  <td key={r.key} className="text-right">
                    {r.metrics.pi === null ? '—' : f.years(r.metrics.dppYears)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        {Math.abs(scen.probabilitySum - 100) > 0.01 && (
          <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">{t('risk.scen.probWarn', { sum: f.num(scen.probabilitySum, 0) })}</p>
        )}
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <Stat
            label={t('risk.scen.expected')}
            value={scen.expectedNpv === null ? '—' : f.money(scen.expectedNpv, currency)}
            tone={scen.expectedNpv === null ? 'neutral' : scen.expectedNpv >= 0 ? 'good' : 'bad'}
            hint={t('risk.scen.expected.hint')}
            info={t('risk.scen.expected.info')}
          />
          <Stat
            label={t('risk.scen.std')}
            value={scen.stdDev === null ? '—' : f.money(scen.stdDev, currency)}
            tone="info"
            hint={t('risk.scen.std.hint')}
            info={t('risk.scen.std.info')}
          />
          <Stat
            label={t('risk.scen.cv')}
            value={scen.cv === null ? '—' : f.num(scen.cv, 2)}
            tone={scen.cv === null ? 'neutral' : scen.cv <= 1 ? 'good' : 'bad'}
            hint={scen.cv === null ? undefined : t(scen.cv <= 0.5 ? 'risk.scen.cv.low' : scen.cv <= 1 ? 'risk.scen.cv.mid' : 'risk.scen.cv.high')}
            info={t('risk.scen.cv.info')}
          />
        </div>
      </Card>

      {/* ------------------------------------------------ чутливість */}
      <Card
        title={t('risk.sens.title')}
        actions={
          <Segmented
            label={t('risk.sens.delta')}
            value={delta}
            onChange={setDelta}
            options={[10, 20, 30].map((d) => ({ value: d, label: `±${d} %` }))}
          />
        }
      >
        <p className={`mb-4 text-sm ${muted}`}>{t('risk.sens.text', { delta })}</p>
        <TornadoChart
          rows={sens.map((r) => ({ name: factorName(r.factor), npvLow: r.npvLow, npvHigh: r.npvHigh }))}
          baseNpv={baseMetrics.npv}
          delta={delta}
          currency={currency}
        />
        <div className="-mx-5 -mb-5 mt-4 overflow-x-auto">
          <table className="table tabular-nums">
            <thead>
              <tr>
                <th>{t('risk.sens.factor')}</th>
                <th className="text-right">NPV −{delta} %</th>
                <th className="text-right">NPV +{delta} %</th>
                <th className="text-right">{t('risk.sens.elasticity')}</th>
                <th className="text-right">{t('risk.sens.critical')}</th>
              </tr>
            </thead>
            <tbody>
              {sens.map((r) => (
                <tr key={r.factor}>
                  <td>{factorName(r.factor)}</td>
                  <td className={`text-right ${npvTone(r.npvLow)}`}>{f.money(r.npvLow, currency)}</td>
                  <td className={`text-right ${npvTone(r.npvHigh)}`}>{f.money(r.npvHigh, currency)}</td>
                  <td className="text-right">{r.elasticity === null ? '—' : f.num(r.elasticity, 2)}</td>
                  <td className="text-right">
                    {r.critical === null ? (
                      <span className={muted}>{t('risk.sens.noCritical')}</span>
                    ) : (
                      <>
                        {signed(r.critical)} %
                        {r.factor === 'rate' && (
                          <div className={`text-xs ${muted}`}>{t('risk.sens.criticalRate', { rate: f.num(discountRate * (1 + r.critical / 100)) })}</div>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={`px-5 py-3 text-xs ${muted}`}>{t('risk.sens.note')}</p>
        </div>
      </Card>

      {/* ------------------------------------------------ Монте-Карло */}
      <Card
        title={t('risk.mc.title')}
        actions={
          <button type="button" className="btn-secondary" onClick={() => setMcp((p) => ({ ...p, seed: (p.seed * 1103515245 + 12345) >>> 0 }))}>
            ↻ {t('risk.mc.rerun')}
          </button>
        }
      >
        <p className={`mb-4 text-sm ${muted}`}>{t('risk.mc.text')}</p>
        <div className="mb-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {(
            [
              ['sdIncome', 'risk.mc.sdIncome', '%', 0, 100, 1],
              ['sdExpense', 'risk.mc.sdExpense', '%', 0, 100, 1],
              ['sdInvestment', 'risk.mc.sdInvestment', '%', 0, 100, 1],
              ['sdRate', 'risk.mc.sdRate', '%', 0, 20, 0.5],
            ] as const
          ).map(([key, label, suffix, min, max, step]) => (
            <div key={key} className="space-y-1">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t(label)}</span>
              <NumInput label={t(label)} value={mcp[key]} min={min} max={max} step={step} suffix={suffix} onChange={(v) => setMcp((p) => ({ ...p, [key]: v }))} />
            </div>
          ))}
          <div className="space-y-1">
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">{t('risk.mc.iterations')}</span>
            <select
              className="input py-1.5"
              aria-label={t('risk.mc.iterations')}
              value={mcp.iterations}
              onChange={(e) => setMcp((p) => ({ ...p, iterations: Number(e.target.value) }))}
            >
              {[1000, 5000, 10000, 20000].map((n) => (
                <option key={n} value={n}>
                  {f.num(n, 0)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label={t('risk.mc.prob')}
            value={`${f.num(mc.probPositive, 1)} %`}
            tone={mcTone}
            hint={t(mcTone === 'good' ? 'risk.mc.prob.good' : mcTone === 'bad' ? 'risk.mc.prob.bad' : 'risk.mc.prob.mid')}
            info={t('risk.mc.prob.info')}
          />
          <Stat
            label={t('risk.mc.mean')}
            value={f.money(mc.mean, currency)}
            tone={mc.mean >= 0 ? 'good' : 'bad'}
            hint={t('risk.mc.mean.hint', { sd: f.money(mc.stdDev, currency) })}
            info={t('risk.mc.mean.info')}
          />
          <Stat
            label="VaR 95 %"
            value={f.money(mc.var95, currency)}
            tone={mc.var95 > 0 ? 'bad' : 'good'}
            hint={mc.var95 > 0 ? t('risk.mc.var.hint', { cvar: f.money(mc.cvar95, currency) }) : t('risk.mc.var.none')}
            info={t('risk.mc.var.info')}
          />
          <Stat
            label={t('risk.mc.interval')}
            value={`${f.num(mc.p5, 0)} … ${f.num(mc.p95, 0)}`}
            tone="info"
            hint={t('risk.mc.interval.hint', { median: f.money(mc.p50, currency) })}
            info={t('risk.mc.interval.info')}
          />
        </div>

        <NpvHistogram bins={mc.histogram} total={mc.iterations} currency={currency} />
        <p className={`mt-3 text-xs ${muted}`}>{t('risk.mc.note', { n: f.num(mc.iterations, 0) })}</p>
      </Card>
    </div>
  )
}
