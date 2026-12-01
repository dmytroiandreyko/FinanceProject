'use client'

import { useState, useTransition } from 'react'
import { logoutAction } from '../actions/auth.ts'
import { renameCategoryAction, setUserRoleAction } from '../actions/admin.ts'
import { navigate } from './navigate.ts'

export function LogoutButton() {
  const [pending, start] = useTransition()
  return (
    <button
      type="button"
      className="rounded-md px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800 hover:text-white"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await logoutAction()
          navigate(r.redirect)
        })
      }
    >
      Вийти
    </button>
  )
}

export function RoleSelect({ userId, role, disabled }: { userId: string; role: string; disabled?: boolean }) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  return (
    <span className="inline-flex flex-col">
      <select
        aria-label="Роль"
        className="input py-1 text-sm"
        defaultValue={role}
        disabled={disabled || pending}
        onChange={(e) => {
          const value = e.target.value
          start(async () => {
            const r = await setUserRoleAction(userId, value)
            setError(r.ok ? null : r.error)
          })
        }}
      >
        <option value="USER">Користувач</option>
        <option value="ANALYST">Аналітик</option>
        <option value="ADMIN">Адміністратор</option>
      </select>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  )
}

export function CategoryName({ id, name }: { id: string; name: string }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(name)
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  if (!editing)
    return (
      <button type="button" className="text-left hover:text-indigo-700" title="Перейменувати" onClick={() => setEditing(true)}>
        {name} <span className="text-xs text-slate-400">✎</span>
      </button>
    )
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const r = await renameCategoryAction(id, value)
          if (r.ok) setEditing(false)
          else setError(r.error)
        })
      }}
    >
      <input aria-label="Назва категорії" className="input py-1 text-sm" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
      <button className="btn-primary px-3 py-1 text-sm" disabled={pending}>
        Зберегти
      </button>
      <button type="button" className="btn-secondary px-3 py-1 text-sm" onClick={() => setEditing(false)}>
        Скасувати
      </button>
      {error && <span className="w-full text-xs text-red-600">{error}</span>}
    </form>
  )
}
