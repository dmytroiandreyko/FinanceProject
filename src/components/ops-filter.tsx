'use client'

import { navigate } from './navigate.ts'
import { useI18n } from './i18n.tsx'

type Option = { value: string; label: string }

/** Фільтр операцій: тип, місяць, категорія — зберігається в адресі сторінки */
export function OpsFilter({
  base,
  type,
  month,
  cat,
  months,
  categories,
}: {
  base: string
  type: string
  month: string
  cat: string
  months: Option[]
  categories: (Option & { type: string })[]
}) {
  const { t } = useI18n()
  const go = (next: { type?: string; month?: string; cat?: string }) => {
    const v = { type, month, cat, ...next }
    // категорія іншого типу більше не підходить
    if (next.type !== undefined && v.cat && !categories.some((c) => c.value === v.cat && (!v.type || c.type === v.type))) v.cat = ''
    const q = new URLSearchParams()
    for (const [k, x] of Object.entries(v)) if (x) q.set(k, x)
    const s = q.toString()
    navigate(s ? `${base}&${s}` : base)
  }
  const select = 'input w-auto py-1.5 text-sm [field-sizing:content]'
  const active = type || month || cat
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label={t('col.type')} className={select} value={type} onChange={(e) => go({ type: e.target.value })}>
        <option value="">{t('filter.allTypes')}</option>
        <option value="INCOME">{t('type.INCOME')}</option>
        <option value="EXPENSE">{t('type.EXPENSE')}</option>
      </select>
      <select aria-label={t('filter.month')} className={select} value={month} onChange={(e) => go({ month: e.target.value })}>
        <option value="">{t('filter.allMonths')}</option>
        {months.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </select>
      <select aria-label={t('col.category')} className={select} value={cat} onChange={(e) => go({ cat: e.target.value })}>
        <option value="">{t('filter.allCategories')}</option>
        {categories
          .filter((c) => !type || c.type === type)
          .map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
      </select>
      {active && (
        <button type="button" className="link text-xs" onClick={() => navigate(base)}>
          {t('filter.reset')}
        </button>
      )}
    </div>
  )
}
