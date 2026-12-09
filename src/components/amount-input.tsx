'use client'

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { formatAmountInput } from '../lib/amount.ts'

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'defaultValue' | 'onChange'> & {
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
}

/** Number of digits and decimal separators before a caret position (spaces are not counted) */
const meaningful = (s: string, end: number) => s.slice(0, end).replace(/[^\d.,]/g, '').length

/**
 * Money field that groups thousands while typing: "1000000" shows as "1 000 000".
 * The submitted text keeps the spaces; the server strips them (see normalizeAmount).
 * Works controlled (value + onChange) or uncontrolled (defaultValue).
 */
export function AmountInput({ value, defaultValue, onChange, className, ...rest }: Props) {
  const ref = useRef<HTMLInputElement>(null)
  const [inner, setInner] = useState(() => formatAmountInput(defaultValue ?? ''))
  const shown = value !== undefined ? formatAmountInput(value) : inner
  const caret = useRef<number | null>(null)

  // React resets forms after a successful action; an uncontrolled field must follow
  useEffect(() => {
    const form = ref.current?.form
    if (!form || value !== undefined) return
    const reset = () => setInner(formatAmountInput(defaultValue ?? ''))
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [defaultValue, value])

  // keep the caret next to the same digit after spaces are inserted or removed
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || caret.current === null || document.activeElement !== el) return
    let pos = 0
    for (let seen = 0; pos < shown.length && seen < caret.current; pos++) if (/[\d.,]/.test(shown[pos])) seen++
    el.setSelectionRange(pos, pos)
    caret.current = null
  }, [shown])

  return (
    <input
      {...rest}
      ref={ref}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={shown}
      className={`${className ?? ''} tabular-nums`}
      onChange={(e) => {
        const raw = e.target.value
        caret.current = meaningful(raw, e.target.selectionStart ?? raw.length)
        const next = formatAmountInput(raw)
        if (value === undefined) setInner(next)
        onChange?.(next)
      }}
    />
  )
}
