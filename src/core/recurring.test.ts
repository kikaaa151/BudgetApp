import { describe, expect, it } from 'vitest'
import { addMonthsClamped, dueOccurrences } from './recurring'

describe('recurring payments', () => {
  it('clamps month ends without drifting', () => {
    expect(addMonthsClamped('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonthsClamped('2027-01-31', 2)).toBe('2027-03-31')
    expect(addMonthsClamped('2026-12-15', 1)).toBe('2027-01-15')
    expect(addMonthsClamped('2028-02-29', 12)).toBe('2029-02-28')
  })

  it('returns only occurrences due up to today, continuing from the last one', () => {
    const rule = { startDate: '2026-11-30', endDate: null, frequency: 'monthly' as const, occurrences: 1 }
    expect(dueOccurrences(rule, '2027-03-01')).toEqual(['2026-12-30', '2027-01-30', '2027-02-28'])
  })

  it('stops at the end date and supports weekly and yearly rules', () => {
    expect(
      dueOccurrences({ startDate: '2026-12-01', endDate: '2026-12-20', frequency: 'weekly', occurrences: 0 }, '2027-01-31'),
    ).toEqual(['2026-12-01', '2026-12-08', '2026-12-15'])
    expect(
      dueOccurrences({ startDate: '2025-06-01', endDate: null, frequency: 'yearly', occurrences: 0 }, '2026-12-27'),
    ).toEqual(['2025-06-01', '2026-06-01'])
  })
})
