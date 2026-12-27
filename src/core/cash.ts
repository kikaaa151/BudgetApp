import type { Cents } from './money'
import { daysInMonth, diffDays, type IsoDate, type Period } from './period'
import type { Frequency } from './types'

export interface DueRule {
  id: string
  amountCents: Cents
  frequency: Frequency
  dueDay: number
  dueMonth: number | null
}

export interface FixedPayment {
  fixedId: string
  dueDate: IsoDate
}

export interface DueItem {
  fixedId: string
  dueDate: IsoDate
  amountCents: Cents
  paid: boolean
  overdue: boolean
}

export interface BalanceAccount {
  id: string
  balanceCents: Cents
  asOf: string
}

export interface BalanceEntry {
  accountId: string | null
  amountCents: Cents
  balanceAt: string | null
}

export interface CashForecast {
  balanceCents: Cents
  unpaidFixedCents: Cents
  availableCents: Cents
  shortfallCents: Cents
  dailyCents: Cents
}

function dateIn(year: number, month: number, day: number): IsoDate {
  const d = Math.min(day, daysInMonth(year, month))
  return `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function paymentId(fixedId: string, dueDate: IsoDate): string {
  return `${fixedId}:${dueDate}`
}

export function dueDatesInPeriod(rule: DueRule, period: Period): IsoDate[] {
  const validDay = Number.isInteger(rule.dueDay) && rule.dueDay >= 1 && rule.dueDay <= 31
  const validMonth = rule.frequency !== 'yearly' || (Number.isInteger(rule.dueMonth) && rule.dueMonth! >= 1 && rule.dueMonth! <= 12)
  if (!validDay || !validMonth) return []
  const [sy, sm] = period.start.split('-').map(Number) as [number, number]
  const dates = new Set<IsoDate>()
  for (let offset = 0; offset <= 2; offset++) {
    const total = sy * 12 + (sm - 1) + offset
    const year = Math.floor(total / 12)
    const month = (total % 12) + 1
    if (rule.frequency === 'yearly' && month !== rule.dueMonth) continue
    const date = dateIn(year, month, rule.dueDay)
    if (date >= period.start && date <= period.end) dates.add(date)
  }
  return [...dates].sort()
}

export function dueItems(
  rules: readonly DueRule[],
  payments: readonly FixedPayment[],
  period: Period,
  today: IsoDate,
): DueItem[] {
  const paid = new Set(payments.map((p) => paymentId(p.fixedId, p.dueDate)))
  return rules
    .flatMap((rule) =>
      dueDatesInPeriod(rule, period).map((dueDate) => {
        const isPaid = paid.has(paymentId(rule.id, dueDate))
        return { fixedId: rule.id, dueDate, amountCents: rule.amountCents, paid: isPaid, overdue: !isPaid && dueDate < today }
      }),
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.fixedId.localeCompare(b.fixedId))
}

export function affectsBalance(entry: Pick<BalanceEntry, 'balanceAt'>, account: Pick<BalanceAccount, 'asOf'>): boolean {
  return entry.balanceAt !== null && entry.balanceAt > account.asOf
}

export function accountBalance(account: BalanceAccount, entries: readonly BalanceEntry[]): Cents {
  return entries
    .filter((e) => e.accountId === account.id && affectsBalance(e, account))
    .reduce((balance, e) => balance + e.amountCents, account.balanceCents)
}

export function balanceEffectFor(entryDate: IsoDate, account: Pick<BalanceAccount, 'asOf'> | undefined, now: string): string | null {
  if (!account) return null
  return entryDate > account.asOf.slice(0, 10) ? now : null
}

export function cashForecast(balanceCents: Cents, items: readonly DueItem[], today: IsoDate, period: Period): CashForecast {
  const unpaidFixedCents = items.filter((i) => !i.paid).reduce((s, i) => s + i.amountCents, 0)
  const availableCents = balanceCents - unpaidFixedCents
  const daysLeft = today > period.end ? 0 : Math.max(1, diffDays(today < period.start ? period.start : today, period.end) + 1)
  return {
    balanceCents,
    unpaidFixedCents,
    availableCents: Math.max(0, availableCents),
    shortfallCents: Math.max(0, -availableCents),
    dailyCents: availableCents > 0 && daysLeft > 0 ? Math.floor(availableCents / daysLeft) : 0,
  }
}

export interface FixedMatchCandidate {
  date: IsoDate
  amountCents: Cents
  description: string
}

export function matchFixedPayment(
  row: FixedMatchCandidate,
  rules: readonly (DueRule & { name: string })[],
  unpaid: readonly DueItem[],
  toleranceDays = 7,
): DueItem | null {
  const normalize = (s: string) =>
    s
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
  const words = new Set(normalize(row.description).split(/[^a-z0-9]+/).filter((w) => w.length >= 4))
  const candidates = unpaid.filter(
    (item) => !item.paid && item.amountCents === row.amountCents && Math.abs(diffDays(item.dueDate, row.date)) <= toleranceDays,
  )
  if (candidates.length <= 1) return candidates[0] ?? null
  const named = candidates.find((item) => {
    const rule = rules.find((r) => r.id === item.fixedId)
    return rule && normalize(rule.name).split(/[^a-z0-9]+/).some((w) => w.length >= 4 && words.has(w))
  })
  return named ?? candidates.sort((a, b) => Math.abs(diffDays(a.dueDate, row.date)) - Math.abs(diffDays(b.dueDate, row.date)))[0]!
}
