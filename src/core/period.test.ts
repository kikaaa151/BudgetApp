import { describe, expect, it } from 'vitest'
import { daysLeftInclusive, monthsBetween, periodFor, previousPeriods } from './period'

describe('periodFor', () => {
  it('runs from payday to the day before the next payday', () => {
    expect(periodFor('2026-03-15', 2)).toEqual({ start: '2026-03-02', end: '2026-04-01', days: 31 })
  })

  it('belongs to the previous period before payday', () => {
    expect(periodFor('2026-03-01', 2)).toEqual({ start: '2026-02-02', end: '2026-03-01', days: 28 })
  })

  it('crosses the year boundary', () => {
    expect(periodFor('2027-01-01', 2)).toEqual({ start: '2026-12-02', end: '2027-01-01', days: 31 })
    expect(periodFor('2026-12-31', 1)).toEqual({ start: '2026-12-01', end: '2026-12-31', days: 31 })
    expect(periodFor('2027-01-02', 2).start).toBe('2027-01-02')
  })

  it('clamps payday to the last day of short months (February)', () => {
    expect(periodFor('2027-02-28', 30)).toEqual({ start: '2027-02-28', end: '2027-03-29', days: 30 })
    expect(periodFor('2027-02-27', 30)).toEqual({ start: '2027-01-30', end: '2027-02-27', days: 29 })
    expect(periodFor('2028-02-29', 31)).toEqual({ start: '2028-02-29', end: '2028-03-30', days: 31 })
  })

  it('rejects invalid payday', () => {
    expect(() => periodFor('2026-01-01', 0)).toThrow()
    expect(() => periodFor('2026-01-01', 32)).toThrow()
  })
})

describe('previousPeriods', () => {
  it('returns contiguous periods ending with the current one', () => {
    const periods = previousPeriods('2027-01-10', 2, 3)
    expect(periods.map((p) => p.start)).toEqual(['2026-11-02', '2026-12-02', '2027-01-02'])
    for (let i = 1; i < periods.length; i++) {
      expect(periods[i]!.start > periods[i - 1]!.end).toBe(true)
    }
  })
})

describe('daysLeftInclusive', () => {
  const period = periodFor('2026-02-10', 1)
  it('counts today', () => {
    expect(daysLeftInclusive('2026-02-01', period)).toBe(28)
    expect(daysLeftInclusive('2026-02-28', period)).toBe(1)
    expect(daysLeftInclusive('2026-03-01', period)).toBe(0)
  })
})

describe('monthsBetween', () => {
  it('counts whole months', () => {
    expect(monthsBetween('2026-12-27', '2027-06-27')).toBe(6)
    expect(monthsBetween('2026-12-27', '2027-06-26')).toBe(5)
    expect(monthsBetween('2027-01-01', '2026-01-01')).toBe(0)
  })
})
