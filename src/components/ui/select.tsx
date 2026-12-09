'use client'

import * as SelectPrimitive from '@radix-ui/react-select'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import * as React from 'react'
import { cn } from '../../lib/utils.ts'

/** shadcn/ui Select (Radix), styled with the app palette */
export const Select = SelectPrimitive.Root
export const SelectValue = SelectPrimitive.Value

export function SelectTrigger({ className, children, ...props }: React.ComponentProps<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger
      className={cn(
        'flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-sm font-medium text-slate-900 tabular-nums outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-400 data-[state=open]:border-indigo-400 data-[state=open]:bg-indigo-50 data-[state=open]:text-indigo-800 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800 dark:data-[state=open]:border-indigo-400/60 dark:data-[state=open]:bg-indigo-500/15 dark:data-[state=open]:text-indigo-200',
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDownIcon className="size-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  )
}

export function SelectContent({ className, children, position = 'popper', ...props }: React.ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        position={position}
        sideOffset={4}
        className={cn(
          'z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-lg shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40',
          className,
        )}
        {...props}
      >
        <SelectPrimitive.Viewport className="p-1">{children}</SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  )
}

export function SelectItem({ className, children, ...props }: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      className={cn(
        'relative flex cursor-default items-center rounded-lg py-1.5 pr-8 pl-3 text-sm text-slate-700 tabular-nums outline-none select-none data-[disabled]:opacity-40 data-[highlighted]:bg-indigo-50 data-[highlighted]:text-indigo-800 data-[state=checked]:font-medium dark:text-slate-200 dark:data-[highlighted]:bg-indigo-500/15 dark:data-[highlighted]:text-indigo-200',
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="absolute right-2.5 flex items-center">
        <CheckIcon className="size-3.5 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}
