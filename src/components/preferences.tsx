'use client'

import { useState } from 'react'
import { LOCALE_NAMES, LOCALES, type Locale } from '../i18n/index.ts'
import { useI18n } from './i18n.tsx'

type Theme = 'light' | 'dark' | 'system'

function setPrefCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; Path=/; Max-Age=31536000; SameSite=Lax`
}

const ICONS: Record<Theme, React.ReactNode> = {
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
  system: (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M3 4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-3v1h2a1 1 0 1 1 0 2H6a1 1 0 1 1 0-2h2v-1H5a2 2 0 0 1-2-2V4Zm2 0h10v8H5V4Z" clipRule="evenodd" />
    </svg>
  ),
}

/** Перемикач теми: застосовується миттєво, зберігається в cookie для серверного рендеру */
export function ThemeSwitcher({ initial }: { initial: Theme }) {
  const { t } = useI18n()
  const [theme, setTheme] = useState<Theme>(initial)
  const choose = (v: Theme) => {
    setTheme(v)
    setPrefCookie('theme', v)
    document.documentElement.dataset.theme = v
  }
  return (
    <div role="radiogroup" aria-label={t('theme.label')} className="flex rounded-lg bg-slate-800 p-0.5">
      {(['light', 'dark', 'system'] as Theme[]).map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={theme === v}
          title={t(`theme.${v}`)}
          aria-label={t(`theme.${v}`)}
          onClick={() => choose(v)}
          className={`grid h-7 w-7 place-items-center rounded-md transition ${theme === v ? 'bg-slate-600 text-white' : 'text-slate-400 hover:text-white'}`}
        >
          {ICONS[v]}
        </button>
      ))}
    </div>
  )
}

/** Перемикач мови: зберігає вибір і перезавантажує RSC-дерево новою мовою */
export function LanguageSwitcher({ locale }: { locale: Locale }) {
  const { t } = useI18n()
  return (
    <select
      aria-label={t('lang.label')}
      value={locale}
      onChange={(e) => {
        setPrefCookie('lang', e.target.value)
        window.history.replaceState(null, '', window.location.href)
      }}
      className="h-8 rounded-lg border-0 bg-slate-800 px-2 text-sm text-slate-200 outline-none focus:ring-2 focus:ring-indigo-400"
    >
      {LOCALES.map((l) => (
        <option key={l} value={l}>
          {LOCALE_NAMES[l]}
        </option>
      ))}
    </select>
  )
}
