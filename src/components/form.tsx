'use client'

import React, { createContext, useActionState, useContext, useEffect, useState, useTransition } from 'react'
import type { ActionState } from '../lib/action-state.ts'
import { deleteFinancingAction } from '../actions/financing.ts'
import { deleteOperationAction, deleteSeriesAction } from '../actions/operations.ts'
import { AmountInput } from './amount-input.tsx'
import { DateInput } from './date-input.tsx'
import { useI18n } from './i18n.tsx'
import { navigate } from './navigate.ts'

type FormAction = (prev: ActionState, fd: FormData) => Promise<ActionState>

const FormCtx = createContext<{ state: ActionState; pending: boolean }>({ state: null, pending: false })

/**
 * Form that calls a Server Function via useActionState.
 * Works without JavaScript too (progressive enhancement).
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  className = '',
  hidden,
  onSuccess,
}: {
  action: FormAction
  children?: React.ReactNode
  submitLabel: string
  className?: string
  hidden?: Record<string, string>
  /** Called after a successful save (e.g. to reset the fields' own state) */
  onSuccess?: () => void
}) {
  const [state, formAction, pending] = useActionState(action, null)
  const { t } = useI18n()

  useEffect(() => {
    if (state?.ok && state.redirect) navigate(state.redirect)
    else if (state?.ok) onSuccess?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  return (
    <FormCtx.Provider value={{ state, pending }}>
      <form action={formAction} className={`space-y-4 ${className}`} noValidate>
        {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        {state?.error && <Alert tone="error">{state.error}</Alert>}
        {state?.ok && state.message && <Alert tone="success">{state.message}</Alert>}
        {children}
        <button type="submit" disabled={pending} className="btn-primary w-full">
          {pending ? t('common.wait') : submitLabel}
        </button>
      </form>
    </FormCtx.Provider>
  )
}

export function useFormState() {
  return useContext(FormCtx)
}

export function Alert({ tone, children }: { tone: 'error' | 'success' | 'info'; children: React.ReactNode }) {
  const styles = {
    error: 'border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/15 text-red-800 dark:text-red-300',
    success: 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
    info: 'border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-800 dark:text-indigo-200',
  }[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-3 py-2 text-sm ${styles}`}>
      {children}
    </div>
  )
}

type FieldProps = {
  name: string
  label: string
  type?: string
  defaultValue?: string | number
  placeholder?: string
  hint?: string
  required?: boolean
  autoComplete?: string
  step?: string
  options?: { value: string; label: string }[]
  textarea?: boolean
}

export function Field({ name, label, type = 'text', defaultValue, hint, options, textarea, ...rest }: FieldProps) {
  const { state } = useFormState()
  const error = state?.fieldErrors?.[name]?.[0]
  const value = state?.values?.[name] ?? (defaultValue !== undefined ? String(defaultValue) : undefined)
  const id = `f-${name}`
  const common = {
    id,
    name,
    defaultValue: value,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-err` : undefined,
    className: `input ${error ? 'border-red-400 focus:ring-red-200 dark:border-red-500/60' : ''}`,
    ...rest,
  }
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-slate-700 dark:text-slate-300">
        {label}
      </label>
      {options ? (
        <select {...common} key={value}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : textarea ? (
        <textarea {...common} rows={3} />
      ) : type === 'date' ? (
        <DateInput
          key={value}
          id={id}
          name={name}
          defaultValue={value}
          required={rest.required}
          aria-invalid={common['aria-invalid']}
          aria-describedby={common['aria-describedby']}
          className={error ? 'border-red-400 dark:border-red-500/60' : ''}
        />
      ) : type === 'amount' ? (
        <AmountInput {...common} key={value} defaultValue={value} />
      ) : (
        <input {...common} type={type} />
      )}
      {error ? (
        <p id={`${id}-err`} className="text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-slate-500 dark:text-slate-400">{hint}</p>
      )}
    </div>
  )
}

type GuardResult = { ok: true; data: unknown } | { ok: false; error: string }

/**
 * Delete-operation button. The Server Function is called with the id directly,
 * without a bound (encrypted) action for every table row.
 */
export function DeleteOperationButton({ projectId, operationId }: { projectId: string; operationId: string }) {
  const { t } = useI18n()
  return (
    <ActionButton
      action={() => deleteOperationAction(projectId, operationId)}
      confirm={t('common.confirmDelete')}
      className="btn-secondary px-2 py-1 text-xs text-red-700 hover:border-red-300 hover:bg-red-50 dark:text-red-400 dark:hover:border-red-500/50 dark:hover:bg-red-500/10"
      armedClassName="btn-danger px-2 py-1 text-xs"
    >
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M8.75 1A2.75 2.75 0 0 0 6 3.75v.44c-.8.08-1.59.18-2.38.3a.75.75 0 1 0 .23 1.49l.15-.03.84 10.5A2.75 2.75 0 0 0 7.58 19h4.84a2.75 2.75 0 0 0 2.74-2.55l.84-10.5.15.03a.75.75 0 0 0 .23-1.49c-.79-.12-1.58-.22-2.38-.3v-.44A2.75 2.75 0 0 0 11.25 1h-2.5ZM10 4c.84 0 1.67.03 2.5.08v-.33c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.33C8.33 4.03 9.16 4 10 4ZM8.58 7.72a.75.75 0 0 0-1.5.06l.3 7.5a.75.75 0 1 0 1.5-.06l-.3-7.5Zm4.34.06a.75.75 0 1 0-1.5-.06l-.3 7.5a.75.75 0 1 0 1.5.06l.3-7.5Z" clipRule="evenodd" /></svg>
      <span className="sr-only sm:not-sr-only">{t('common.delete')}</span>
    </ActionButton>
  )
}

export function DeleteFinancingButton({ projectId, itemId }: { projectId: string; itemId: string }) {
  const { t } = useI18n()
  return (
    <ActionButton
      action={() => deleteFinancingAction(projectId, itemId)}
      confirm={t('fin.deleteConfirm')}
      className="btn-secondary px-2 py-1 text-xs text-red-700 hover:border-red-300 hover:bg-red-50 dark:text-red-400 dark:hover:border-red-500/50 dark:hover:bg-red-500/10"
      armedClassName="btn-danger px-2 py-1 text-xs"
    >
      {t('common.delete')}
    </ActionButton>
  )
}

export function DeleteSeriesButton({ projectId, seriesId, count }: { projectId: string; seriesId: string; count: number }) {
  const { t } = useI18n()
  return (
    <ActionButton
      action={() => deleteSeriesAction(projectId, seriesId)}
      confirm={t('ops.deleteSeriesConfirm', { n: count })}
      className="btn-secondary px-2 py-1 text-xs text-red-700 hover:border-red-300 hover:bg-red-50 dark:text-red-400 dark:hover:border-red-500/50 dark:hover:bg-red-500/10"
      armedClassName="btn-danger px-2 py-1 text-xs"
    >
      {t('ops.deleteSeries', { n: count })}
    </ActionButton>
  )
}

/**
 * Button for a form-less action (delete, block…). Dangerous actions
 * require a second click to confirm.
 */
export function ActionButton({
  action,
  children,
  confirm,
  className = 'btn-secondary',
  armedClassName = 'btn-danger',
}: {
  action: () => Promise<GuardResult>
  children: React.ReactNode
  confirm?: string
  className?: string
  armedClassName?: string
}) {
  const [pending, start] = useTransition()
  const [armed, setArmed] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!armed) return
    const timer = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(timer)
  }, [armed])

  return (
    <span className="inline-flex flex-col items-start">
      <button
        type="button"
        disabled={pending}
        className={armed ? armedClassName : className}
        onClick={() => {
          if (confirm && !armed) return setArmed(true)
          setArmed(false)
          start(async () => {
            const res = await action()
            if (!res.ok) return setError(res.error)
            setError(null)
            const to = (res.data as { redirect?: string } | null)?.redirect
            if (to) navigate(to)
          })
        }}
      >
        {pending ? '…' : armed ? confirm : children}
      </button>
      {error && <span className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</span>}
    </span>
  )
}
