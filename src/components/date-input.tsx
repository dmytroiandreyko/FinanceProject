'use client'

import { CalendarIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { enGB, uk } from 'react-day-picker/locale'
import { cn } from '../lib/utils.ts'
import { useI18n } from './i18n.tsx'
import { Calendar } from './ui/calendar.tsx'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover.tsx'

type Props = {
  id?: string
  name: string
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
  required?: boolean
  className?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

const pad = (n: number) => String(n).padStart(2, '0')
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const fromIso = (s: string | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '')
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : undefined
}

/**
 * Date field built on shadcn/ui Popover + Calendar (Radix + react-day-picker).
 * The popover flips above the field when there is no room below; the month/year
 * lists are clamped to the calendar's own height. Submits YYYY-MM-DD through a
 * hidden input, so server parsing is unchanged. Controlled (value + onChange) or
 * uncontrolled (defaultValue).
 */
export function DateInput({ id, name, value, defaultValue, onChange, required, className, ...aria }: Props) {
  const f = useI18n()
  const { t } = f
  const [inner, setInner] = useState(defaultValue ?? '')
  const current = value ?? inner
  const selected = fromIso(current)
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState<Date>(selected ?? new Date())
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const hidden = useRef<HTMLInputElement>(null)

  const set = (iso: string) => {
    if (value === undefined) setInner(iso)
    onChange?.(iso)
  }

  // React resets forms after a successful action; an uncontrolled field must follow
  useEffect(() => {
    const form = hidden.current?.form
    if (!form || value !== undefined) return
    const reset = () => setInner(defaultValue ?? '')
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [defaultValue, value])

  const year = new Date().getFullYear()
  const choose = (d: Date | undefined) => {
    set(d ? toIso(d) : '')
    setOpen(false)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        if (o) setMonth(selected ?? new Date())
        setOpen(o)
      }}
    >
      <input ref={hidden} type="hidden" name={name} value={current} />
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          aria-required={required || undefined}
          {...aria}
          className={cn('input flex items-center justify-between gap-2 text-left tabular-nums', className)}
        >
          <span className={current ? '' : 'text-slate-400 dark:text-slate-500'}>{current ? f.date(current) : t('date.choose')}</span>
          <CalendarIcon className="size-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent ref={setBox} aria-label={t('date.choose')}>
        <Calendar
          boundary={box}
          mode="single"
          required={false}
          selected={selected}
          onSelect={choose}
          month={month}
          onMonthChange={setMonth}
          captionLayout="dropdown"
          startMonth={new Date(Math.min(year - 30, selected?.getFullYear() ?? year), 0)}
          endMonth={new Date(Math.max(year + 30, selected?.getFullYear() ?? year), 11)}
          locale={f.locale === 'uk' ? uk : enGB}
          weekStartsOn={1}
          fixedWeeks
          showOutsideDays
          autoFocus
          labels={{
            labelPrevious: () => t('date.prev'),
            labelNext: () => t('date.next'),
            labelMonthDropdown: () => t('date.month'),
            labelYearDropdown: () => t('date.year'),
          }}
        />
        <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
          <button
            type="button"
            className="rounded-full px-3 py-1 text-sm font-medium text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-500/15"
            onClick={() => choose(new Date())}
          >
            {t('date.today')}
          </button>
          {!required && current && (
            <button
              type="button"
              className="rounded-full px-3 py-1 text-sm text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              onClick={() => choose(undefined)}
            >
              {t('date.clear')}
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
