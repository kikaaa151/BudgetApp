import type { BudgetResult, Suggestion } from '../../../core/budget'
import type { Cents } from '../../../core/money'
import { parseAmount } from '../../../core/money'
import { addDays, daysInMonth, type IsoDate } from '../../../core/period'
import { DEFAULT_CATEGORY_KEYS, DEFAULT_CATEGORY_SETUP, type DefaultCategoryKey, type Frequency, type IncomeSource } from '../../../core/types'
import type { CategoryRow, ExpenseRow, RecurringRow } from '../../../data/types'

export const MAX_AMOUNT_CENTS: Cents = 100_000_000
export const MAX_NAME_LENGTH = 100
export const CUSTOM_BASE_SHARE = 10
export const DEFAULT_PAYDAY = 2
export const DEFAULT_SAVINGS_PCT = 20
export const SAVINGS_PRESETS = [10, 20, 30] as const

export type ValidationError =
  | 'required'
  | 'tooLong'
  | 'amount'
  | 'amountPositive'
  | 'amountNegative'
  | 'amountTooLarge'
  | 'date'
  | 'datePast'
  | 'savedOverTarget'
  | 'dateFuture'
  | 'dateTooOld'
  | 'noteTooLong'

export type Result<T> = { ok: true; value: T } | { ok: false; error: ValidationError }

const ok = <T>(value: T): Result<T> => ({ ok: true, value })
const fail = <T>(error: ValidationError): Result<T> => ({ ok: false, error })

export function validateName(raw: string): Result<string> {
  const name = raw.trim().replace(/\s+/g, ' ')
  if (!name) return fail('required')
  if (name.length > MAX_NAME_LENGTH) return fail('tooLong')
  return ok(name)
}

export function validateAmount(raw: string, { allowZero = false }: { allowZero?: boolean } = {}): Result<Cents> {
  const text = raw.trim()
  if (!text) return allowZero ? ok(0) : fail('required')
  const cents = parseAmount(text)
  if (cents === null) return fail('amount')
  if (cents < 0) return fail(allowZero ? 'amountNegative' : 'amountPositive')
  if (cents === 0 && !allowZero) return fail('amountPositive')
  if (cents > MAX_AMOUNT_CENTS) return fail('amountTooLarge')
  return ok(cents)
}

export function validateBalance(raw: string): Result<Cents> {
  const text = raw.trim().replace(/^[−–]/, '-')
  if (!text) return fail('required')
  const cents = parseAmount(text)
  if (cents === null) return fail('amount')
  if (Math.abs(cents) > MAX_AMOUNT_CENTS) return fail('amountTooLarge')
  return ok(cents)
}

export const DUE_DAYS: readonly number[] = Array.from({ length: 31 }, (_, i) => i + 1)
export const MONTHS: readonly number[] = Array.from({ length: 12 }, (_, i) => i + 1)

/** A day-of-month date usable for formatting a due day ("10. 3."), clamped to the month length. */
export function dueDateSample(day: number, month: number): IsoDate {
  const d = Math.min(day, daysInMonth(2000, month))
  return `2000-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function isIsoDate(value: string): value is IsoDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

export function validateTargetDate(raw: string, today: IsoDate): Result<IsoDate | null> {
  const text = raw.trim()
  if (!text) return ok(null)
  if (!isIsoDate(text)) return fail('date')
  if (text <= today) return fail('datePast')
  return ok(text)
}

export function validateSaved(raw: string, targetCents: Cents | null): Result<Cents> {
  const saved = validateAmount(raw, { allowZero: true })
  if (!saved.ok) return saved
  if (targetCents !== null && saved.value > targetCents) return fail('savedOverTarget')
  return saved
}

export const MAX_NOTE_LENGTH = 200
export const RECEIPT_MAX_AGE_DAYS = 366

export function minReceiptDate(today: IsoDate): IsoDate {
  return addDays(today, -RECEIPT_MAX_AGE_DAYS)
}

export function validateReceiptDate(raw: string, today: IsoDate): Result<IsoDate> {
  const text = raw.trim()
  if (!text) return fail('required')
  if (!isIsoDate(text)) return fail('date')
  if (text > today) return fail('dateFuture')
  if (text < minReceiptDate(today)) return fail('dateTooOld')
  return ok(text)
}

export function validateNote(raw: string): Result<string> {
  const note = raw.trim().replace(/\s+/g, ' ')
  return note.length > MAX_NOTE_LENGTH ? fail('noteTooLong') : ok(note)
}

export const WINDFALL_STEP = 5

export function clampPayday(day: number): number {
  if (!Number.isFinite(day)) return DEFAULT_PAYDAY
  return Math.min(31, Math.max(1, Math.round(day)))
}

export type IncomeType = 'regular' | 'irregular' | 'yearly'
export const INCOME_TYPES: readonly IncomeType[] = ['regular', 'irregular', 'yearly']

export function incomeType(source: Pick<IncomeSource, 'kind' | 'frequency'>): IncomeType {
  if (source.frequency === 'yearly') return 'yearly'
  return source.kind === 'irregular' ? 'irregular' : 'regular'
}

export function incomeFields(type: IncomeType): { kind: IncomeSource['kind']; frequency: Frequency } {
  if (type === 'yearly') return { kind: 'regular', frequency: 'yearly' }
  return { kind: type, frequency: 'monthly' }
}

export function buildDefaultCategories(
  nameOf: (key: DefaultCategoryKey) => string,
  makeId: () => string,
): Omit<CategoryRow, 'updatedAt'>[] {
  return DEFAULT_CATEGORY_KEYS.map((key) => ({
    id: makeId(),
    key,
    name: nameOf(key),
    minCents: 0,
    ...DEFAULT_CATEGORY_SETUP[key],
  }))
}

export function usefulSuggestions(budget: Pick<BudgetResult, 'suggestions' | 'minimumsCents'>): Suggestion[] {
  return budget.suggestions.filter((s) => s.kind !== 'reduce_minimums' || s.cents <= budget.minimumsCents)
}

export interface CategoryUsage {
  expenses: number
  recurring: number
  canDelete: boolean
}

export function categoryUsage(
  category: Pick<CategoryRow, 'id' | 'key'>,
  expenses: readonly Pick<ExpenseRow, 'categoryId'>[],
  recurring: readonly Pick<RecurringRow, 'categoryId'>[],
): CategoryUsage {
  const used = {
    expenses: expenses.filter((e) => e.categoryId === category.id).length,
    recurring: recurring.filter((r) => r.categoryId === category.id).length,
  }
  return { ...used, canDelete: !category.key && used.expenses === 0 && used.recurring === 0 }
}
