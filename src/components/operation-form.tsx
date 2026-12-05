'use client'

import { useState } from 'react'
import { saveOperationAction } from '../actions/operations.ts'
import { ActionForm, Field } from './form.tsx'
import { NEW_CATEGORY } from '../lib/category.ts'
import { useI18n } from './i18n.tsx'

type Category = { id: string; name: string; type: 'INCOME' | 'EXPENSE' | 'INVESTMENT' }

export function OperationForm({
  projectId,
  projectCurrency,
  categories,
  types,
  operation,
}: {
  projectId: string
  projectCurrency: string
  categories: Category[]
  /** Які типи можна вибрати; один тип — без поля вибору */
  types: Category['type'][]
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
  const [type, setType] = useState<Category['type']>(operation?.type ?? types[0])
  const options = categories.filter((c) => c.type === type)
  const [repeat, setRepeat] = useState('NONE')
  const [custom, setCustom] = useState(options.length === 0)
  const [resetKey, setResetKey] = useState(0)
  const changeType = (v: Category['type']) => {
    setType(v)
    setCustom(!categories.some((c) => c.type === v))
  }
  const today = new Date().toISOString().slice(0, 10)

  return (
    <ActionForm
      action={saveOperationAction}
      submitLabel={operation ? t('ops.saveChanges') : t(types.length === 1 && types[0] === 'INVESTMENT' ? 'invest.add' : 'ops.add')}
      hidden={{ projectId, operationId: operation?.id ?? '' }}
      onSuccess={() => {
        setRepeat('NONE')
        setCustom(false)
        setResetKey((k) => k + 1)
      }}
    >
      {types.length === 1 && <input type="hidden" name="type" value={types[0]} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {types.length > 1 && (
          <div className="space-y-1">
            <label htmlFor="f-type" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              {t('ops.type')}
            </label>
            <select id="f-type" name="type" className="input" value={type} onChange={(e) => changeType(e.target.value as Category['type'])}>
              {types.map((v) => (
                <option key={v} value={v}>
                  {t(v === 'INVESTMENT' ? 'type.INVESTMENT.long' : `type.${v}`)}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="space-y-1">
          <label htmlFor="f-categoryId" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            {t('ops.category')}
          </label>
          <select
            key={`${type}-${resetKey}`}
            id="f-categoryId"
            name="categoryId"
            className="input"
            defaultValue={operation?.type === type ? operation.categoryId : (options[0]?.id ?? NEW_CATEGORY)}
            onChange={(e) => setCustom(e.target.value === NEW_CATEGORY)}
          >
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value={NEW_CATEGORY}>{t('ops.customCategory')}</option>
          </select>
        </div>
        {custom && (
          <Field key={`new-${type}`} name="newCategory" label={t('ops.customCategoryName')} placeholder={t('ops.customCategoryPh')} required />
        )}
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
        {!operation && (
          <>
            <div className="space-y-1">
              <label htmlFor="f-repeat" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                {t('ops.repeat')}
              </label>
              <select key={resetKey} id="f-repeat" name="repeat" className="input" value={repeat} onChange={(e) => setRepeat(e.target.value)}>
                {(['NONE', 'MONTH', 'QUARTER', 'YEAR'] as const).map((v) => (
                  <option key={v} value={v}>
                    {t(`ops.repeat.${v}`)}
                  </option>
                ))}
              </select>
            </div>
            {repeat !== 'NONE' && <Field name="repeatUntil" label={t('ops.repeatUntil')} type="date" required hint={t('ops.repeatHint')} />}
          </>
        )}
      </div>
    </ActionForm>
  )
}
