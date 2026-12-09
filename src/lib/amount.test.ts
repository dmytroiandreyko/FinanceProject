import { describe, expect, it } from 'vitest'
import { formatAmountInput, normalizeAmount } from './amount.ts'
import { operationSchema } from './schemas.ts'

describe('formatAmountInput', () => {
  it('groups thousands with spaces', () => {
    expect(formatAmountInput('1000000')).toBe('1 000 000')
    expect(formatAmountInput('12345')).toBe('12 345')
    expect(formatAmountInput('999')).toBe('999')
  })
  it('keeps the decimal separator and at most 2 decimals', () => {
    expect(formatAmountInput('1234567,891')).toBe('1 234 567,89')
    expect(formatAmountInput('1500.5')).toBe('1 500.5')
    expect(formatAmountInput(',5')).toBe('0,5')
  })
  it('drops letters, extra separators and leading zeros', () => {
    expect(formatAmountInput('00 12a3.4.5')).toBe('123.45')
    expect(formatAmountInput('')).toBe('')
  })
})

describe('normalizeAmount', () => {
  it('turns grouped text into a parseable number', () => {
    expect(normalizeAmount('1 000 000,50')).toBe('1000000.50')
    expect(normalizeAmount('2 500')).toBe('2500')
  })
  it('is accepted by the operation schema', () => {
    const r = operationSchema.shape.amount.safeParse('1 000 000,5')
    expect(r.success && r.data).toBe(1000000.5)
  })
})
