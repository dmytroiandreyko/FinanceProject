'use client'

import { useI18n } from './i18n.tsx'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select.tsx'

/**
 * Picks one month / quarter / year of the analysis (or the whole project).
 * The choice goes to the URL (?at=index), so the server recomputes the stats and charts for it.
 */
export function PeriodPicker({ href, labels, current }: { href: string; labels: string[]; current: number | null }) {
  const { t } = useI18n()
  return (
    <Select
      value={current === null ? 'all' : String(current)}
      onValueChange={(v) => window.location.assign(v === 'all' ? href : `${href}&at=${v}`)}
    >
      <SelectTrigger aria-label={t('period.pick')} className="h-7 min-w-36 py-0 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        <SelectItem value="all">{t('period.all')}</SelectItem>
        {labels.map((label, i) => (
          <SelectItem key={i} value={String(i)}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
