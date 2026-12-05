import { describe, expect, it } from 'vitest'
import { MAX_REPEATS, repeatDates } from './recurrence.ts'

const d = (s: string) => new Date(s + 'T00:00:00Z')
const iso = (xs: Date[] | null) => xs?.map((x) => x.toISOString().slice(0, 10))

describe('repeatDates', () => {
  it('щомісяця, включно з кінцевою датою', () => {
    expect(iso(repeatDates(d('2026-01-15'), d('2026-04-15'), 'MONTH'))).toEqual(['2026-01-15', '2026-02-15', '2026-03-15', '2026-04-15'])
  })

  it('31 число переходить на останній день короткого місяця і повертається', () => {
    expect(iso(repeatDates(d('2026-01-31'), d('2026-03-31'), 'MONTH'))).toEqual(['2026-01-31', '2026-02-28', '2026-03-31'])
  })

  it('щокварталу та щороку', () => {
    expect(iso(repeatDates(d('2026-01-01'), d('2026-12-31'), 'QUARTER'))).toEqual(['2026-01-01', '2026-04-01', '2026-07-01', '2026-10-01'])
    expect(iso(repeatDates(d('2024-02-29'), d('2026-03-01'), 'YEAR'))).toEqual(['2024-02-29', '2025-02-28', '2026-02-28'])
  })

  it('кінцева дата раніше за першу — порожньо', () => {
    expect(repeatDates(d('2026-05-01'), d('2026-04-01'), 'MONTH')).toEqual([])
  })

  it('забагато повторень — null', () => {
    expect(repeatDates(d('2000-01-01'), d('2100-01-01'), 'MONTH')).toBeNull()
    expect(repeatDates(d('2000-01-01'), d('2009-12-01'), 'MONTH')).toHaveLength(MAX_REPEATS)
  })
})
