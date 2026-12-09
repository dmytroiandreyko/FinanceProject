'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { logoutAction } from '../actions/auth.ts'
import { LOCALE_NAMES, LOCALES, type Locale } from '../i18n/index.ts'
import { useI18n } from './i18n.tsx'
import { navigate } from './navigate.ts'

type Theme = 'light' | 'dark' | 'system'

function setPrefCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; Path=/; Max-Age=31536000; SameSite=Lax`
}

const ICONS: Record<'light' | 'dark', React.ReactNode> = {
  light: (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true">
      <path d="M10 2a1 1 0 0 1 1 1v1a1 1 0 1 1-2 0V3a1 1 0 0 1 1-1Zm0 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2a1 1 0 0 1 1 1v1a1 1 0 1 1-2 0v-1a1 1 0 0 1 1-1Zm8-6a1 1 0 0 1-1 1h-1a1 1 0 1 1 0-2h1a1 1 0 0 1 1 1ZM4 10a1 1 0 0 1-1 1H2a1 1 0 1 1 0-2h1a1 1 0 0 1 1 1Zm11.66-5.66a1 1 0 0 1 0 1.41l-.7.71a1 1 0 1 1-1.42-1.41l.71-.71a1 1 0 0 1 1.41 0ZM6.46 13.54a1 1 0 0 1 0 1.41l-.7.71a1 1 0 0 1-1.42-1.41l.71-.71a1 1 0 0 1 1.41 0Zm9.2 2.12a1 1 0 0 1-1.41 0l-.71-.7a1 1 0 0 1 1.41-1.42l.71.71a1 1 0 0 1 0 1.41ZM6.46 6.46a1 1 0 0 1-1.41 0l-.71-.7a1 1 0 0 1 1.41-1.42l.71.71a1 1 0 0 1 0 1.41Z" />
    </svg>
  ),
  dark: (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true">
      <path d="M17.29 13.29A8 8 0 0 1 6.71 2.71a8 8 0 1 0 10.58 10.58Z" />
    </svg>
  ),
}

type MenuUser = { name: string; email: string; role: 'USER' | 'ANALYST' | 'ADMIN' }

const sectionLabel = 'pb-1.5 text-xs text-slate-500 dark:text-slate-400'

function Choice({ active, onClick, children, label }: { active: boolean; onClick: () => void; children: React.ReactNode; label?: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-sm transition ${
        active
          ? 'bg-white font-medium text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
      }`}
    >
      {children}
    </button>
  )
}

/**
 * User menu in the header: the name stays visible, while role, language, theme
 * and sign-out live in a dropdown. Guests get only language and theme.
 */
export function UserMenu({ user, locale, theme: initialTheme }: { user: MenuUser | null; locale: Locale; theme: Theme }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [theme, setTheme] = useState<Theme>(initialTheme)
  // the "system" theme (default until the user picks one) is shown as the actual light/dark
  const shown: Theme = theme !== 'system' ? theme : typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  const [pending, start] = useTransition()
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const chooseTheme = (v: Theme) => {
    setTheme(v)
    setPrefCookie('theme', v)
    document.documentElement.dataset.theme = v
  }
  const chooseLocale = (l: Locale) => {
    if (l === locale) return
    setPrefCookie('lang', l)
    // the intercepted history call reloads the RSC tree in the new language
    window.history.replaceState(null, '', window.location.href)
  }
  const logout = () =>
    start(async () => {
      const r = await logoutAction()
      navigate(r.redirect)
    })

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={user ? undefined : t('menu.settings')}
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-2 rounded-md py-1 text-sm text-slate-700 transition hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white ${open ? 'bg-slate-900/5 dark:bg-white/5' : ''} ${user ? 'pr-2 pl-1' : 'px-2'}`}
      >
        {user ? (
          <>
            <span className="grid h-7 w-7 place-items-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200" aria-hidden="true">
              {user.name.trim().charAt(0).toUpperCase()}
            </span>
            <span className="hidden max-w-40 truncate sm:inline">{user.name}</span>
          </>
        ) : (
          <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden="true">
            <path
              fillRule="evenodd"
              d="M8.34 1.8a1 1 0 0 1 .98-.8h1.36a1 1 0 0 1 .98.8l.25 1.27c.53.2 1.02.48 1.46.83l1.23-.42a1 1 0 0 1 1.19.45l.68 1.18a1 1 0 0 1-.2 1.25l-.98.86a6 6 0 0 1 0 1.69l.98.85a1 1 0 0 1 .2 1.25l-.68 1.18a1 1 0 0 1-1.19.45l-1.23-.42c-.44.35-.93.63-1.46.83l-.25 1.27a1 1 0 0 1-.98.8H9.32a1 1 0 0 1-.98-.8l-.25-1.27a5.5 5.5 0 0 1-1.46-.83l-1.23.42a1 1 0 0 1-1.19-.45l-.68-1.18a1 1 0 0 1 .2-1.25l.98-.85a6 6 0 0 1 0-1.7l-.98-.85a1 1 0 0 1-.2-1.25l.68-1.18a1 1 0 0 1 1.19-.45l1.23.42c.44-.35.93-.63 1.46-.83l.25-1.27ZM10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"
              clipRule="evenodd"
            />
          </svg>
        )}
        <svg viewBox="0 0 20 20" className={`h-4 w-4 text-slate-400 transition ${open ? 'rotate-180' : ''}`} fill="currentColor" aria-hidden="true">
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.06l3.71-3.83a.75.75 0 1 1 1.08 1.04l-4.25 4.39a.75.75 0 0 1-1.08 0L5.21 8.27a.75.75 0 0 1 .02-1.06Z" clipRule="evenodd" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-56 rounded-lg border border-slate-300 bg-surface py-3 text-slate-800 shadow-[0_8px_24px_-12px_rgb(0_0_0/0.25)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          {user && (
            <div className="border-b border-slate-100 px-4 pb-3 dark:border-slate-800">
              <div className="truncate font-medium text-slate-900 dark:text-white">{user.name}</div>
              <div className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</div>
              <span className="mt-2 inline-flex rounded-sm bg-indigo-50 px-1.5 py-0.5 text-xs font-medium text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300">
                {t(`role.${user.role}`)}
              </span>
            </div>
          )}

          <div className={`px-4 ${user ? 'pt-3' : ''}`}>
            <div className={sectionLabel}>{t('lang.label')}</div>
            <div role="radiogroup" aria-label={t('lang.label')} className="flex gap-1 rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800">
              {LOCALES.map((l) => (
                <Choice key={l} active={l === locale} onClick={() => chooseLocale(l)}>
                  {LOCALE_NAMES[l]}
                </Choice>
              ))}
            </div>
          </div>

          <div className="px-4 pt-3">
            <div className={sectionLabel}>{t('theme.label')}</div>
            <div role="radiogroup" aria-label={t('theme.label')} className="flex gap-1 rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800">
              {(['light', 'dark'] as const).map((v) => (
                <Choice key={v} active={shown === v} onClick={() => chooseTheme(v)} label={t(`theme.${v}`)}>
                  {ICONS[v]}
                  {t(`theme.${v}`)}
                </Choice>
              ))}
            </div>
          </div>

          {user && (
            <div className="mt-3 border-t border-slate-100 px-2 pt-2 dark:border-slate-800">
              <button
                type="button"
                role="menuitem"
                disabled={pending}
                onClick={logout}
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-500/10"
              >
                <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true">
                  <path
                    fillRule="evenodd"
                    d="M3 4.25A2.25 2.25 0 0 1 5.25 2h5.5A2.25 2.25 0 0 1 13 4.25v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 0-.75-.75h-5.5a.75.75 0 0 0-.75.75v11.5c0 .41.34.75.75.75h5.5a.75.75 0 0 0 .75-.75v-2a.75.75 0 0 1 1.5 0v2A2.25 2.25 0 0 1 10.75 18h-5.5A2.25 2.25 0 0 1 3 15.75V4.25Zm10.47 2.22a.75.75 0 0 1 1.06 0l3 3a.75.75 0 0 1 0 1.06l-3 3a.75.75 0 1 1-1.06-1.06l1.72-1.72H8.75a.75.75 0 0 1 0-1.5h6.44l-1.72-1.72a.75.75 0 0 1 0-1.06Z"
                    clipRule="evenodd"
                  />
                </svg>
                {pending ? t('common.wait') : t('nav.logout')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
