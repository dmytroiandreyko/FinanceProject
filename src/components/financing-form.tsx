'use client'

import { useMemo, useState } from 'react'
import { saveFinancingAction } from '../actions/financing.ts'
import type { DictKey } from '../i18n/index.ts'
import { itemSchedule, KIND_FIELDS, monthlyDepreciation, SOURCE_KINDS, USE_KINDS, type FinancingKind } from '../lib/financing.ts'
import type { LoanMethod } from '../lib/loan.ts'
import { normalizeAmount } from '../lib/amount.ts'
import { AmountInput } from './amount-input.tsx'
import { DateInput } from './date-input.tsx'
import { ActionForm, useFormState } from './form.tsx'
import { useI18n } from './i18n.tsx'

export type FinancingFormItem = {
  id: string
  kind: FinancingKind
  name: string
  amount: number
  date: string
  rate: number | null
  months: number | null
  graceMonths: number
  method: LoanMethod | null
  upfront: number | null
  share: number | null
}

const label = 'block text-sm font-medium text-slate-700 dark:text-slate-300'

/** Field whose value feeds the live calculation (hence controlled) */
function Input({
  name,
  text,
  value,
  onChange,
  hint,
  suffix,
  type = 'number',
  placeholder,
}: {
  name: string
  text: string
  value: string
  onChange: (v: string) => void
  hint?: string
  suffix?: string
  type?: string
  placeholder?: string
}) {
  const { state } = useFormState()
  const error = state?.fieldErrors?.[name]?.[0]
  return (
    <div className="space-y-1">
      <label htmlFor={`fin-${name}`} className={label}>
        {text}
      </label>
      <div className="relative">
        {type === 'date' ? (
          <DateInput id={`fin-${name}`} name={name} value={value} onChange={onChange} required aria-invalid={error ? true : undefined} className={error ? 'border-red-400 dark:border-red-500/60' : ''} />
        ) : type === 'amount' ? (
          <AmountInput
            id={`fin-${name}`}
            name={name}
            value={value}
            placeholder={placeholder}
            onChange={onChange}
            aria-invalid={error ? true : undefined}
            className={`input ${suffix ? 'pr-12' : ''} ${error ? 'border-red-400 dark:border-red-500/60' : ''}`}
          />
        ) : (
        <input
          id={`fin-${name}`}
          name={name}
          type={type}
          step={type === 'number' ? 'any' : undefined}
          min={type === 'number' ? 0 : undefined}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          className={`input ${suffix ? 'pr-10' : ''} ${error ? 'border-red-400 dark:border-red-500/60' : ''}`}
        />
        )}
        {suffix && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-slate-500">{suffix}</span>}
      </div>
      {error ? <p className="text-xs text-red-600 dark:text-red-400">{error}</p> : hint && <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  )
}

const str = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v))

export function FinancingForm({ projectId, currency, item }: { projectId: string; currency: string; item?: FinancingFormItem }) {
  const f = useI18n()
  const { t } = f
  const today = new Date().toISOString().slice(0, 10)
  const init = () => ({
    kind: item?.kind ?? ('LOAN' as FinancingKind),
    name: item?.name ?? '',
    amount: str(item?.amount),
    date: item?.date ?? today,
    rate: str(item?.rate),
    months: str(item?.months),
    grace: item?.graceMonths ? String(item.graceMonths) : '',
    method: item?.method ?? ('ANNUITY' as LoanMethod),
    upfront: str(item?.upfront),
    share: str(item?.share),
  })
  const [v, setV] = useState(init)
  const set = (k: keyof ReturnType<typeof init>) => (x: string) => setV((s) => ({ ...s, [k]: x }))
  const fields = KIND_FIELDS[v.kind]
  const num = (x: string) => (x.trim() === '' ? null : Number(normalizeAmount(x)))

  // Live calculation: payment, overpayment, depreciation
  const preview = useMemo(() => {
    const amount = num(v.amount)
    if (!amount || amount <= 0) return null
    const data = {
      kind: v.kind,
      name: v.name,
      amount,
      date: new Date(v.date + 'T00:00:00Z'),
      rate: num(v.rate),
      months: num(v.months),
      graceMonths: num(v.grace) ?? 0,
      method: v.method,
      upfront: num(v.upfront),
      share: num(v.share),
    }
    const rows: [string, string][] = []
    if ((v.kind === 'LOAN' || v.kind === 'LEASING') && data.rate !== null && data.months && data.months >= 1 && data.months <= 360) {
      if (v.kind === 'LEASING' && (data.upfront ?? 0) >= amount) return null
      const s = itemSchedule(data)!
      const payments = s.rows.map((r) => r.payment)
      const min = Math.min(...payments)
      const max = Math.max(...payments)
      rows.push([
        t('fin.preview.payment'),
        Math.abs(max - min) < 1 ? f.money(max, currency) : t('fin.preview.range', { min: f.money(min, currency), max: f.money(max, currency) }),
      ])
      rows.push([t('fin.preview.interest'), f.money(s.totalInterest, currency)])
      rows.push([t('fin.preview.total'), f.money(s.totalPaid + (data.upfront ?? 0), currency)])
    } else if (v.kind === 'RENT' && data.months) {
      rows.push([t('fin.preview.rentTotal'), f.money(amount * data.months, currency)])
    } else if (v.kind === 'EQUIPMENT' && data.months) {
      rows.push([t('fin.preview.depreciation'), f.money(monthlyDepreciation(data) ?? 0, currency)])
    }
    return rows
  }, [v, currency, f, t])

  const note = v.kind === 'OWN_FUNDS' || v.kind === 'GRANT' || v.kind === 'INVESTOR' || v.kind === 'OTHER_SOURCE' ? t('fin.note.source') : t(`fin.note.${v.kind}` as DictKey)

  return (
    <ActionForm
      action={saveFinancingAction}
      submitLabel={item ? t('ops.saveChanges') : t('fin.add')}
      hidden={{ projectId, itemId: item?.id ?? '' }}
      onSuccess={() => setV(init())}
    >
      <Input name="name" type="text" text={t('fin.f.name')} value={v.name} onChange={set('name')} placeholder={t(`fin.kind.${v.kind}`)} />
      <div className="space-y-1">
        <label htmlFor="fin-kind" className={label}>
          {t('fin.f.kind')}
        </label>
        <select id="fin-kind" name="kind" className="input" value={v.kind} onChange={(e) => set('kind')(e.target.value)}>
          <optgroup label={t('fin.sources')}>
            {SOURCE_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`fin.kind.${k}`)}
              </option>
            ))}
          </optgroup>
          <optgroup label={t('fin.uses')}>
            {USE_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`fin.kind.${k}`)}
              </option>
            ))}
          </optgroup>
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="amount" type="amount" text={t(`fin.f.amount.${v.kind}`)} value={v.amount} onChange={set('amount')} suffix={currency} />
        <Input name="date" type="date" text={t('fin.f.date')} value={v.date} onChange={set('date')} />
        {fields.rate && <Input name="rate" text={t('fin.f.rate')} value={v.rate} onChange={set('rate')} suffix="%" />}
        {fields.months && (
          <Input
            name="months"
            text={t(`fin.f.months.${v.kind}` as DictKey)}
            value={v.months}
            onChange={set('months')}
            hint={v.kind === 'EQUIPMENT' ? t('fin.f.monthsHint') : undefined}
          />
        )}
        {fields.upfront && <Input name="upfront" type="amount" text={t(`fin.f.upfront.${v.kind}` as DictKey)} value={v.upfront} onChange={set('upfront')} suffix={currency} />}
        {fields.grace && <Input name="graceMonths" text={t('fin.f.grace')} value={v.grace} onChange={set('grace')} hint={t('fin.f.graceHint')} />}
        {fields.share && <Input name="share" text={t('fin.f.share')} value={v.share} onChange={set('share')} suffix="%" />}
      </div>
      {fields.method && (
        <div className="space-y-1">
          <label htmlFor="fin-method" className={label}>
            {t('fin.f.method')}
          </label>
          <select id="fin-method" name="method" className="input" value={v.method} onChange={(e) => set('method')(e.target.value)}>
            {(['ANNUITY', 'EQUAL_PRINCIPAL', 'BULLET'] as const).map((m) => (
              <option key={m} value={m}>
                {t(`fin.method.${m}`)}
              </option>
            ))}
          </select>
        </div>
      )}

      {preview && preview.length > 0 && (
        <dl className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-surface-muted px-3 text-sm dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-800/40">
          {preview.map(([k, val]) => (
            <div key={k} className="flex items-baseline justify-between gap-3 py-2">
              <dt className="text-slate-600 dark:text-slate-400">{k}</dt>
              <dd className="font-medium text-slate-900 tabular-nums dark:text-slate-100">{val}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{note}</p>
    </ActionForm>
  )
}
