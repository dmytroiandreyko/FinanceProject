'use client'

import { useState } from 'react'
import { saveOperationAction } from '../actions/operations.ts'
import { ActionForm, Field } from './form.tsx'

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
  const [type, setType] = useState<Category['type']>(operation?.type ?? 'INCOME')
  const options = categories.filter((c) => c.type === type)
  const today = new Date().toISOString().slice(0, 10)

  return (
    <ActionForm
      action={saveOperationAction}
      submitLabel={operation ? 'Зберегти зміни' : 'Додати операцію'}
      hidden={{ projectId, operationId: operation?.id ?? '' }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="f-type" className="block text-sm font-medium text-slate-700">
            Тип операції
          </label>
          <select id="f-type" name="type" className="input" value={type} onChange={(e) => setType(e.target.value as Category['type'])}>
            <option value="INCOME">Дохід</option>
            <option value="EXPENSE">Витрата</option>
            <option value="INVESTMENT">Інвестиція (капіталовкладення)</option>
          </select>
        </div>
        <Field
          key={type}
          name="categoryId"
          label="Категорія"
          defaultValue={operation?.type === type ? operation.categoryId : options[0]?.id}
          options={options.map((c) => ({ value: c.id, label: c.name }))}
        />
        <Field name="amount" label="Сума" type="number" step="0.01" defaultValue={operation?.amount} placeholder="0.00" required />
        <Field
          name="currency"
          label="Валюта"
          defaultValue={operation?.currency ?? projectCurrency}
          options={['UAH', 'USD', 'EUR'].map((c) => ({ value: c, label: c }))}
          hint={`Перерахунок у ${projectCurrency} — за курсом НБУ на дату операції`}
        />
        <Field name="date" label="Дата" type="date" defaultValue={operation?.date ?? today} required />
        <Field name="description" label="Опис" defaultValue={operation?.description} placeholder="Необов’язково" />
      </div>
    </ActionForm>
  )
}
