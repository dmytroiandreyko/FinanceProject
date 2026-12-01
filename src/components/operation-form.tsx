'use client'

import { useState } from 'react'
import { saveOperationAction } from '../actions/operations.ts'
import { ActionForm, Field } from './form.tsx'
import { useI18n } from './i18n.tsx'

type Category = { id: string; name: string; type: 'INCOME' | 'EXPENSE' | 'INVESTMENT' }

export function OperationForm({
  projectId,
  projectCurrency,
  categories,
  operation,
}: {
  projectId: string
  projectCurrency: string
  categories: Category[]
  operation?: {
    id: string
    type: Category['type']
    categoryId: string
    amount: number
    currency: string
    date: string
    description: string
  }
}) {
  const { t } = useI18n()
  const [type, setType] = useState<Category['type']>(operation?.type ?? 'INCOME')
  const options = categories.filter((c) => c.type === type)
  const today = new Date().toISOString().slice(0, 10)

  return (
    <ActionForm
      action={saveOperationAction}
      submitLabel={operation ? t('ops.saveChanges') : t('ops.add')}
      hidden={{ projectId, operationId: operation?.id ?? '' }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="f-type" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            {t('ops.type')}
          </label>
          <select id="f-type" name="type" className="input" value={type} onChange={(e) => setType(e.target.value as Category['type'])}>
            <option value="INCOME">{t('type.INCOME')}</option>
            <option value="EXPENSE">{t('type.EXPENSE')}</option>
            <option value="INVESTMENT">{t('type.INVESTMENT.long')}</option>
          </select>
        </div>
        <Field
          key={type}
          name="categoryId"
          label={t('ops.category')}
          defaultValue={operation?.type === type ? operation.categoryId : options[0]?.id}
          options={options.map((c) => ({ value: c.id, label: c.name }))}
        />
        <Field name="amount" label={t('ops.amount')} type="number" step="0.01" defaultValue={operation?.amount} placeholder="0.00" required />
        <Field
          name="currency"
          label={t('ops.currency')}
          defaultValue={operation?.currency ?? projectCurrency}
          options={['UAH', 'USD', 'EUR'].map((c) => ({ value: c, label: c }))}
          hint={t('ops.currencyHint', { currency: projectCurrency })}
        />
        <Field name="date" label={t('ops.date')} type="date" defaultValue={operation?.date ?? today} required />
        <Field name="description" label={t('ops.description')} defaultValue={operation?.description} placeholder={t('common.optional')} />
      </div>
    </ActionForm>
  )
}
