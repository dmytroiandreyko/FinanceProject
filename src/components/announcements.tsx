'use client'

import { InfoIcon, TriangleAlertIcon, XIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { deleteAnnouncementAction, toggleAnnouncementAction } from '../actions/admin.ts'
import { ActionButton } from './form.tsx'
import { useI18n } from './i18n.tsx'

type Item = { id: string; title: string; text: string; tone: 'INFO' | 'WARNING' }

const KEY = 'forecasta:dismissed-announcements'

const readDismissed = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

/**
 * Admin announcements under the header. A dismissed one is remembered in this browser;
 * nothing is shown until mounted so dismissed banners don't flash on load.
 */
export function AnnouncementBanner({ items }: { items: Item[] }) {
  const { t } = useI18n()
  const [dismissed, setDismissed] = useState<string[] | null>(null)
  useEffect(() => setDismissed(readDismissed()), [])
  if (dismissed === null) return null
  const visible = items.filter((i) => !dismissed.includes(i.id))
  if (visible.length === 0) return null
  const dismiss = (id: string) => {
    // keep only ids that are still live so the list doesn't grow forever
    const next = [...dismissed.filter((d) => items.some((i) => i.id === d)), id]
    localStorage.setItem(KEY, JSON.stringify(next))
    setDismissed(next)
  }
  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-2 px-4 pt-4 sm:px-8">
      {visible.map((i) => {
        const warn = i.tone === 'WARNING'
        const Icon = warn ? TriangleAlertIcon : InfoIcon
        return (
          <div
            key={i.id}
            role={warn ? 'alert' : 'status'}
            className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
              warn
                ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200'
                : 'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-100'
            }`}
          >
            <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div className="flex-1">
              {i.title && <p className="font-semibold">{i.title}</p>}
              <p className="whitespace-pre-line">{i.text}</p>
            </div>
            <button
              type="button"
              onClick={() => dismiss(i.id)}
              className="-m-1 rounded-md p-1 opacity-70 hover:opacity-100"
              aria-label={t('ann.dismiss')}
            >
              <XIcon className="size-4" aria-hidden="true" />
            </button>
          </div>
        )
      })}
    </div>
  )
}

/** Admin controls for one announcement */
export function AnnouncementControls({ id, active }: { id: string; active: boolean }) {
  const { t } = useI18n()
  return (
    <div className="flex items-center gap-2">
      <ActionButton action={() => toggleAnnouncementAction(id)}>{t(active ? 'ann.hide' : 'ann.show')}</ActionButton>
      <ActionButton
        action={() => deleteAnnouncementAction(id)}
        confirm={t('common.confirmDelete')}
        className="btn-secondary px-2 py-1 text-xs text-red-700 hover:border-red-300 hover:bg-red-50 dark:text-red-400 dark:hover:border-red-500/50 dark:hover:bg-red-500/10"
        armedClassName="btn-danger px-2 py-1 text-xs"
      >
        {t('common.delete')}
      </ActionButton>
    </div>
  )
}
