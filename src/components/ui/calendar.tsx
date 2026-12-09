'use client'

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import * as React from 'react'
import { DayPicker, type DropdownProps } from 'react-day-picker'
import { cn } from '../../lib/utils.ts'
import { Select, SelectContent, SelectItem, SelectTrigger } from './select.tsx'

/** Element the month/year lists must stay inside (the calendar popover) */
const BoundaryCtx = React.createContext<Element | null>(null)

/** Month/year picker as a Radix Select whose list is clamped to the calendar's own box */
function CalendarDropdown({ options = [], value, onChange, 'aria-label': ariaLabel }: DropdownProps) {
  const boundary = React.useContext(BoundaryCtx)
  const current = options.find((o) => o.value === Number(value))
  return (
    <Select
      value={String(value)}
      onValueChange={(v) => onChange?.({ target: { value: v } } as React.ChangeEvent<HTMLSelectElement>)}
    >
      <SelectTrigger aria-label={ariaLabel}>{current?.label}</SelectTrigger>
      <SelectContent collisionBoundary={boundary} collisionPadding={6} side="bottom" avoidCollisions>
        {options.map((o) => (
          <SelectItem key={o.value} value={String(o.value)} disabled={o.disabled}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** shadcn/ui Calendar (react-day-picker v9), styled with the app palette */
export function Calendar({
  className,
  classNames,
  boundary = null,
  ...props
}: React.ComponentProps<typeof DayPicker> & { boundary?: Element | null }) {
  return (
    <BoundaryCtx.Provider value={boundary}>
      <DayPicker
        className={cn('w-[16.5rem]', className)}
        classNames={{
          months: 'relative',
          month: 'space-y-2',
          nav: 'absolute inset-x-0 top-0 flex items-center justify-between',
          button_previous:
            'flex size-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
          button_next:
            'flex size-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
          month_caption: 'flex h-8 items-center justify-center',
          dropdowns: 'relative z-10 flex items-center gap-1.5',
          caption_label: 'text-sm font-medium first-letter:uppercase',
          month_grid: 'w-full border-collapse',
          weekdays: 'flex',
          weekday: 'flex-1 py-1 text-center text-xs font-normal text-slate-500 dark:text-slate-400',
          week: 'mt-0.5 flex w-full',
          day: 'flex flex-1 justify-center p-0',
          day_button:
            'flex size-9 items-center justify-center rounded-full text-sm tabular-nums text-slate-700 transition-colors outline-none hover:bg-indigo-50 hover:text-indigo-800 focus-visible:ring-2 focus-visible:ring-indigo-400 dark:text-slate-200 dark:hover:bg-indigo-500/15 dark:hover:text-indigo-200',
          selected:
            '[&>button]:bg-indigo-600 [&>button]:font-medium [&>button]:text-white [&>button]:hover:bg-indigo-600 [&>button]:hover:text-white dark:[&>button]:bg-indigo-400 dark:[&>button]:text-slate-950',
          today: '[&>button]:ring-1 [&>button]:ring-indigo-400 [&>button]:ring-inset',
          outside: '[&>button]:text-slate-300 dark:[&>button]:text-slate-600',
          disabled: 'opacity-40',
          hidden: 'invisible',
          ...classNames,
        }}
        components={{
          Chevron: ({ orientation }) =>
            orientation === 'left' ? <ChevronLeftIcon className="size-4" aria-hidden="true" /> : <ChevronRightIcon className="size-4" aria-hidden="true" />,
          Dropdown: CalendarDropdown,
        }}
        {...props}
      />
    </BoundaryCtx.Provider>
  )
}
