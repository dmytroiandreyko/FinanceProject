'use client'

import { deleteEmployeeAction, saveEmployeeAction, saveTaxSettingsAction } from '../actions/taxes.ts'
import type { DictKey } from '../i18n/index.ts'
import { TAX_REGIMES, type TaxRegime } from '../lib/taxes.ts'
import { ActionButton, ActionForm, Field, useFormState } from './form.tsx'
import { useI18n } from './i18n.tsx'

function PayrollCheckbox({ checked }: { checked: boolean }) {
  const { t } = useI18n()
  const { state } = useFormState()
  const value = state?.values?.payrollInOps
  return (
    <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
      <input
        type="checkbox"
        name="payrollInOps"
        defaultChecked={value === undefined ? checked : value === 'on'}
        className="mt-0.5 size-4 shrink-0 rounded border-slate-300 accent-indigo-600 dark:border-slate-600"
      />
      <span>
        {t('tax.payrollInOps')}
        <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{t('tax.payrollInOpsHint')}</span>
      </span>
    </label>
  )
}

export function TaxSettingsForm({ projectId, regime, payrollInOps }: { projectId: string; regime: TaxRegime; payrollInOps: boolean }) {
  const { t } = useI18n()
  return (
    <ActionForm action={saveTaxSettingsAction} submitLabel={t('common.save')} hidden={{ projectId }}>
      <Field
        name="taxRegime"
        label={t('tax.regime')}
        defaultValue={regime}
        options={TAX_REGIMES.map((r) => ({ value: r, label: t(`tax.regime.${r}` as DictKey) }))}
        hint={t('tax.regimeHint')}
      />
      <PayrollCheckbox checked={payrollInOps} />
    </ActionForm>
  )
}

export function EmployeeForm({
  projectId,
  employee,
}: {
  projectId: string
  employee?: { id: string; role: string; count: number; salary: number; startDate: string; endDate: string | null }
}) {
  const { t } = useI18n()
  const today = new Date().toISOString().slice(0, 10)
  return (
    <ActionForm
      action={saveEmployeeAction}
      submitLabel={employee ? t('common.save') : t('tax.emp.add')}
      hidden={{ projectId, employeeId: employee?.id ?? '' }}
    >
      <Field name="role" label={t('tax.emp.role')} defaultValue={employee?.role} placeholder={t('tax.emp.rolePh')} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="count" label={t('tax.emp.count')} type="number" defaultValue={employee?.count ?? 1} required />
        <Field name="salary" label={t('tax.emp.salary')} type="amount" defaultValue={employee?.salary} hint={t('tax.emp.salaryHint')} required />
        <Field name="startDate" label={t('tax.emp.start')} type="date" defaultValue={employee?.startDate ?? today} required />
        <Field name="endDate" label={t('tax.emp.end')} type="date" defaultValue={employee?.endDate ?? ''} hint={t('tax.emp.endHint')} />
      </div>
    </ActionForm>
  )
}

export function DeleteEmployeeButton({ projectId, employeeId }: { projectId: string; employeeId: string }) {
  const { t } = useI18n()
  return (
    <ActionButton
      action={() => deleteEmployeeAction(projectId, employeeId)}
      confirm={t('common.confirmDelete')}
      className="btn-secondary px-2 py-1 text-xs text-red-700 hover:border-red-300 hover:bg-red-50 dark:text-red-400 dark:hover:border-red-500/50 dark:hover:bg-red-500/10"
      armedClassName="btn-danger px-2 py-1 text-xs"
    >
      {t('common.delete')}
    </ActionButton>
  )
}
