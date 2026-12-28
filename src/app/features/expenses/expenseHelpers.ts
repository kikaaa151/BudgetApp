import { parseAmount, type Cents } from '../../../core/money'
import { addDays, periodFor, type IsoDate, type Period } from '../../../core/period'
import { addMonthsClamped, nthOccurrence, type RecurringFrequency } from '../../../core/recurring'
import type { ExpenseRow, RecurringRow } from '../../../data/types'

export const MAX_DESCRIPTION = 200
export const MAX_AMOUNT_CENTS = 100_000_000
export const MIN_DATE: IsoDate = '2000-01-01'

export interface FieldError {
  key: string
  values?: Record<string, string | number>
}

export type AmountResult = { cents: Cents; error?: undefined } | { cents?: undefined; error: FieldError }

export function validateAmount(input: string): AmountResult {
  if (!input.trim()) return { error: { key: 'common:validation.amount' } }
  const cents = parseAmount(input)
  if (cents === null) return { error: { key: 'common:validation.amount' } }
  if (cents <= 0) return { error: { key: 'common:validation.amountPositive' } }
  if (cents > MAX_AMOUNT_CENTS) return { error: { key: 'common:validation.amountTooLarge' } }
  return { cents }
}

export function isIsoDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(Date.UTC(y, mo - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d
}

export function maxExpenseDate(today: IsoDate): IsoDate {
  return addMonthsClamped(today, 12)
}

/** Validates a date from `<input type="date">`; `max` is the latest allowed date (inclusive). */
export function validateDate(value: string, max: IsoDate): FieldError | null {
  if (!value) return { key: 'expenses:form.dateRequired' }
  if (!isIsoDate(value)) return { key: 'common:validation.date' }
  if (value < MIN_DATE) return { key: 'expenses:form.dateTooEarly' }
  if (value > max) return { key: 'expenses:form.dateTooLate', values: { max } }
  return null
}

export function validateDescription(value: string, required: boolean): FieldError | null {
  if (required && !value.trim()) return { key: 'expenses:form.descriptionRequired' }
  if (value.trim().length > MAX_DESCRIPTION) return { key: 'common:validation.tooLong', values: { max: MAX_DESCRIPTION } }
  return null
}

export interface ExpenseDraft {
  amount: string
  description: string
  categoryId: string | null
  date: string
}

export type ExpenseErrors = Partial<Record<keyof ExpenseDraft, FieldError>>

export interface ExpenseValue {
  amountCents: Cents
  description: string
  categoryId: string
  spentOn: IsoDate
}

export function validateExpense(draft: ExpenseDraft, today: IsoDate): { errors: ExpenseErrors; value: ExpenseValue | null } {
  const errors: ExpenseErrors = {}
  const amount = validateAmount(draft.amount)
  if (amount.error) errors.amount = amount.error
  const description = validateDescription(draft.description, false)
  if (description) errors.description = description
  if (!draft.categoryId) errors.categoryId = { key: 'expenses:form.categoryRequired' }
  const date = validateDate(draft.date, maxExpenseDate(today))
  if (date) errors.date = date
  if (Object.keys(errors).length || amount.cents === undefined || !draft.categoryId) return { errors, value: null }
  return {
    errors,
    value: { amountCents: amount.cents, description: draft.description.trim(), categoryId: draft.categoryId, spentOn: draft.date },
  }
}

export function shiftPeriod(period: Period, payday: number, delta: number): Period {
  let current = period
  for (let i = 0; i < Math.abs(delta); i++) {
    current = periodFor(delta > 0 ? addDays(current.end, 1) : addDays(current.start, -1), payday)
  }
  return current
}

export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

const longWords = (text: string) => foldText(text).split(/[^a-z0-9]+/).filter((w) => w.length >= 4)

/** A fixed expense the recurring rule probably duplicates: same amount and a shared word of 4+ letters. */
export function overlappingFixed<F extends { name: string; amountCents: Cents }>(
  rule: { description: string; amountCents: Cents },
  fixed: readonly F[],
): F | undefined {
  const words = new Set(longWords(rule.description))
  return fixed.find((x) => x.amountCents === rule.amountCents && longWords(x.name).some((w) => words.has(w)))
}

export interface ExpenseFilter {
  period: Period
  categoryId: string
  query: string
}

export function filterExpenses<T extends Pick<ExpenseRow, 'spentOn' | 'categoryId' | 'description'>>(expenses: readonly T[], filter: ExpenseFilter): T[] {
  const query = foldText(filter.query)
  return expenses.filter(
    (e) =>
      e.spentOn >= filter.period.start &&
      e.spentOn <= filter.period.end &&
      (!filter.categoryId || e.categoryId === filter.categoryId) &&
      (!query || foldText(e.description).includes(query)),
  )
}

export interface DateGroup<T> {
  date: IsoDate
  items: T[]
  totalCents: Cents
}

export function groupByDate<T extends Pick<ExpenseRow, 'spentOn' | 'amountCents' | 'updatedAt'>>(expenses: readonly T[]): DateGroup<T>[] {
  const sorted = [...expenses].sort((a, b) => b.spentOn.localeCompare(a.spentOn) || b.updatedAt.localeCompare(a.updatedAt))
  const groups: DateGroup<T>[] = []
  for (const e of sorted) {
    const last = groups.at(-1)
    if (last && last.date === e.spentOn) {
      last.items.push(e)
      last.totalCents += e.amountCents
    } else {
      groups.push({ date: e.spentOn, items: [e], totalCents: e.amountCents })
    }
  }
  return groups
}

/** Number of occurrences that fall strictly before `today` (those are treated as already handled). */
export function occurrencesBefore(startDate: IsoDate, frequency: RecurringFrequency, today: IsoDate, max = 10_000): number {
  let n = 0
  while (n < max && nthOccurrence(startDate, frequency, n) < today) n++
  return n
}

type RuleFields = Pick<RecurringRow, 'startDate' | 'frequency' | 'active' | 'occurrences'>

export function resolveOccurrences(previous: RuleFields | null, next: Omit<RuleFields, 'occurrences'>, today: IsoDate): number {
  if (!previous) return 0
  const scheduleChanged = previous.startDate !== next.startDate || previous.frequency !== next.frequency
  const reactivated = !previous.active && next.active
  return scheduleChanged || reactivated ? occurrencesBefore(next.startDate, next.frequency, today) : previous.occurrences
}

export type RecurringState = { kind: 'next'; date: IsoDate } | { kind: 'ended' } | { kind: 'paused' }

export function recurringState(rule: Pick<RecurringRow, 'startDate' | 'endDate' | 'frequency' | 'occurrences' | 'active'>): RecurringState {
  const next = nthOccurrence(rule.startDate, rule.frequency, rule.occurrences)
  if (rule.endDate && next > rule.endDate) return { kind: 'ended' }
  if (!rule.active) return { kind: 'paused' }
  return { kind: 'next', date: next }
}

export interface RecurringDraft {
  amount: string
  description: string
  categoryId: string
  frequency: RecurringFrequency
  startDate: string
  endDate: string
  active: boolean
}

export type RecurringErrors = Partial<Record<'amount' | 'description' | 'categoryId' | 'startDate' | 'endDate', FieldError>>

export function validateRecurring(draft: RecurringDraft, today: IsoDate): RecurringErrors {
  const errors: RecurringErrors = {}
  const amount = validateAmount(draft.amount)
  if (amount.error) errors.amount = amount.error
  const description = validateDescription(draft.description, true)
  if (description) errors.description = description
  if (!draft.categoryId) errors.categoryId = { key: 'expenses:form.categoryRequired' }
  const start = validateDate(draft.startDate, maxExpenseDate(today))
  if (start) errors.startDate = start
  if (draft.endDate) {
    if (!isIsoDate(draft.endDate)) errors.endDate = { key: 'common:validation.date' }
    else if (!start && draft.endDate < draft.startDate) errors.endDate = { key: 'expenses:recurring.form.endBeforeStart' }
  }
  return errors
}
