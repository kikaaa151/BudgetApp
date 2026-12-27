import { addDays, daysInMonth, type IsoDate } from './period'

export type RecurringFrequency = 'weekly' | 'monthly' | 'yearly'

export interface RecurringRule {
  startDate: IsoDate
  endDate: IsoDate | null
  frequency: RecurringFrequency
  occurrences: number
}

export function addMonthsClamped(date: IsoDate, months: number): IsoDate {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  const total = y * 12 + (m - 1) + months
  const year = Math.floor(total / 12)
  const month = (total % 12) + 1
  const day = Math.min(d, daysInMonth(year, month))
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function nthOccurrence(start: IsoDate, frequency: RecurringFrequency, n: number): IsoDate {
  if (frequency === 'weekly') return addDays(start, 7 * n)
  return addMonthsClamped(start, frequency === 'monthly' ? n : 12 * n)
}

export function dueOccurrences(rule: RecurringRule, today: IsoDate, max = 500): IsoDate[] {
  const dates: IsoDate[] = []
  for (let n = rule.occurrences; dates.length < max; n++) {
    const date = nthOccurrence(rule.startDate, rule.frequency, n)
    if (date > today || (rule.endDate && date > rule.endDate)) break
    dates.push(date)
  }
  return dates
}
