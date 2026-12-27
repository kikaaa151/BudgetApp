export type IsoDate = string

export interface Period {
  start: IsoDate
  end: IsoDate
  days: number
}

const DAY_MS = 86_400_000

export function toUtc(date: IsoDate): number {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y!, m! - 1, d!)
}

export function fromUtc(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10)
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtc(toUtc(date) + days * DAY_MS)
}

export function diffDays(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS)
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function todayIso(now: Date = new Date()): IsoDate {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function paydayIn(year: number, month: number, payday: number): IsoDate {
  const normalizedYear = year + Math.floor((month - 1) / 12)
  const normalizedMonth = ((((month - 1) % 12) + 12) % 12) + 1
  const day = Math.min(payday, daysInMonth(normalizedYear, normalizedMonth))
  return `${normalizedYear}-${String(normalizedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function periodFor(date: IsoDate, payday: number): Period {
  if (!Number.isInteger(payday) || payday < 1 || payday > 31) throw new RangeError('payday must be 1–31')
  const [y, m] = date.split('-').map(Number) as [number, number]
  const thisMonth = paydayIn(y, m, payday)
  const start = date >= thisMonth ? thisMonth : paydayIn(y, m - 1, payday)
  const [sy, sm] = start.split('-').map(Number) as [number, number]
  const end = addDays(paydayIn(sy, sm + 1, payday), -1)
  return { start, end, days: diffDays(start, end) + 1 }
}

export function previousPeriods(date: IsoDate, payday: number, count: number): Period[] {
  const periods: Period[] = []
  let current = periodFor(date, payday)
  for (let i = 0; i < count; i++) {
    periods.unshift(current)
    current = periodFor(addDays(current.start, -1), payday)
  }
  return periods
}

export function daysLeftInclusive(today: IsoDate, period: Period): number {
  if (today < period.start) return period.days
  if (today > period.end) return 0
  return diffDays(today, period.end) + 1
}

export function monthsBetween(from: IsoDate, to: IsoDate): number {
  const [fy, fm, fd] = from.split('-').map(Number) as [number, number, number]
  const [ty, tm, td] = to.split('-').map(Number) as [number, number, number]
  return Math.max(0, (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0))
}
