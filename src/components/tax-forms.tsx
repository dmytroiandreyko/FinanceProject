'use client'

import { useState, useTransition } from 'react'
import { deleteEmployeeAction, saveEmployeeAction, setPayrollInOpsAction } from '../actions/taxes.ts'
import { ActionButton, ActionForm, Field } from './form.tsx'
import { useI18n } from './i18n.tsx'
import { Switch } from './ui/switch.tsx'

/** Auto-saving switch: salaries are already entered as operations, so only the employer's ЄСВ is added */
export function PayrollSwitch({ projectId, checked }: { projectId: string; checked: boolean }) {
  const { t } = useI18n()
  const [on, setOn] = useState(checked)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="flex items-start gap-3 text-sm">
      <Switch
        id="payroll-in-ops"
        checked={on}
        disabled={pending}
        className="mt-0.5"
        onCheckedChange={(v) => {
          setOn(v)
          start(async () => {
            const res = await setPayrollInOpsAction(projectId, v)
            if (!res.ok) {
              setOn(!v)
              setError(res.error)
            } else setError(null)
          })
        }}
      />
      <label htmlFor="payroll-in-ops" className="cursor-pointer text-slate-700 dark:text-slate-300">
        {t('tax.payrollInOps')}
        <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{t('tax.payrollInOpsHint')}</span>
        {error && <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{error}</span>}
      </label>
    </div>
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
        <Field name="salary" label={t('tax.emp.salary')} type="amount" defaultValue={employee?.salary} required />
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
