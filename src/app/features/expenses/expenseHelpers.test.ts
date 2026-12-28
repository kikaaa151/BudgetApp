import { describe, expect, it } from 'vitest'
import { periodFor } from '../../../core/period'
import { nthOccurrence } from '../../../core/recurring'
import {
  filterExpenses,
  groupByDate,
  maxExpenseDate,
  occurrencesBefore,
  overlappingFixed,
  recurringState,
  resolveOccurrences,
  shiftPeriod,
  validateExpense,
  validateRecurring,
  type RecurringDraft,
} from './expenseHelpers'

const TODAY = '2026-12-27'
const draft = { amount: '12,40', description: ' Lidl nákup ', categoryId: 'food', date: TODAY }

describe('overlappingFixed', () => {
  const fixed = [{ name: 'Nájom byt', amountCents: 65_000 }, { name: 'Netflix', amountCents: 1_399 }]
  it('needs the same amount and a shared word of at least 4 letters (diacritics ignored)', () => {
    expect(overlappingFixed({ description: 'Prevod najom', amountCents: 65_000 }, fixed)?.name).toBe('Nájom byt')
    expect(overlappingFixed({ description: 'Prevod najom', amountCents: 64_000 }, fixed)).toBeUndefined()
    expect(overlappingFixed({ description: 'byt', amountCents: 65_000 }, fixed)).toBeUndefined()
  })
})

describe('validateExpense', () => {
  it('returns a trimmed value in cents for a valid draft', () => {
    expect(validateExpense(draft, TODAY)).toEqual({
      errors: {},
      value: { amountCents: 1240, description: 'Lidl nákup', categoryId: 'food', spentOn: TODAY },
    })
  })

  it('reports each invalid field', () => {
    const { errors, value } = validateExpense({ amount: '0', description: 'x'.repeat(201), categoryId: null, date: '' }, TODAY)
    expect(value).toBeNull()
    expect(errors.amount?.key).toBe('common:validation.amountPositive')
    expect(errors.description?.key).toBe('common:validation.tooLong')
    expect(errors.categoryId?.key).toBe('expenses:form.categoryRequired')
    expect(errors.date?.key).toBe('expenses:form.dateRequired')
  })

  it('rejects garbage amounts and amounts over the limit', () => {
    expect(validateExpense({ ...draft, amount: '12,4,5' }, TODAY).errors.amount?.key).toBe('common:validation.amount')
    expect(validateExpense({ ...draft, amount: '2 000 000' }, TODAY).errors.amount?.key).toBe('common:validation.amountTooLarge')
  })

  it('allows dates up to one year ahead, not later', () => {
    expect(maxExpenseDate(TODAY)).toBe('2027-12-27')
    expect(validateExpense({ ...draft, date: '2027-12-27' }, TODAY).errors.date).toBeUndefined()
    expect(validateExpense({ ...draft, date: '2027-12-28' }, TODAY).errors.date).toEqual({
      key: 'expenses:form.dateTooLate',
      values: { max: '2027-12-27' },
    })
    expect(validateExpense({ ...draft, date: '2026-02-30' }, TODAY).errors.date?.key).toBe('common:validation.date')
    expect(validateExpense({ ...draft, date: '1999-12-31' }, TODAY).errors.date?.key).toBe('expenses:form.dateTooEarly')
  })
})

describe('groupByDate', () => {
  it('groups newest day first with day totals, newest entry first within a day', () => {
    const rows = [
      { id: 'a', spentOn: '2026-12-20', amountCents: 100, updatedAt: '1' },
      { id: 'b', spentOn: '2026-12-21', amountCents: 250, updatedAt: '1' },
      { id: 'c', spentOn: '2026-12-20', amountCents: 300, updatedAt: '2' },
    ]
    const groups = groupByDate(rows)
    expect(groups.map((g) => [g.date, g.totalCents, g.items.map((i) => i.id)])).toEqual([
      ['2026-12-21', 250, ['b']],
      ['2026-12-20', 400, ['c', 'a']],
    ])
  })
})

describe('filterExpenses', () => {
  const period = periodFor('2026-12-27', 2)
  const rows = [
    { spentOn: '2026-12-01', categoryId: 'food', description: 'Kaufland' },
    { spentOn: '2026-12-05', categoryId: 'food', description: 'LIDL SK Ružinov' },
    { spentOn: '2026-12-06', categoryId: 'transport', description: 'Bolt jazda' },
  ]
  it('keeps the period, category and diacritics-insensitive text match', () => {
    expect(filterExpenses(rows, { period, categoryId: '', query: '' })).toHaveLength(2)
    expect(filterExpenses(rows, { period, categoryId: 'food', query: '' })).toHaveLength(1)
    expect(filterExpenses(rows, { period, categoryId: '', query: 'ruzinov' })[0]?.description).toBe('LIDL SK Ružinov')
  })
})

describe('shiftPeriod', () => {
  it('moves between pay periods and handles short months', () => {
    const current = periodFor('2026-12-27', 2)
    expect(current).toMatchObject({ start: '2026-12-02', end: '2027-01-01' })
    expect(shiftPeriod(current, 2, -1)).toMatchObject({ start: '2026-11-02', end: '2026-12-01' })
    expect(shiftPeriod(current, 2, 1)).toMatchObject({ start: '2027-01-02', end: '2027-02-01' })
    expect(shiftPeriod(periodFor('2027-01-31', 31), 31, 1)).toMatchObject({ start: '2027-02-28', end: '2027-03-30' })
    expect(shiftPeriod(current, 2, -3)).toMatchObject({ start: '2026-09-02' })
  })
})

describe('recurring occurrences', () => {
  it('counts occurrences strictly before today', () => {
    expect(occurrencesBefore('2026-10-27', 'monthly', TODAY)).toBe(2)
    expect(occurrencesBefore('2026-12-28', 'monthly', TODAY)).toBe(0)
    expect(occurrencesBefore('2026-12-06', 'weekly', TODAY)).toBe(3)
  })

  const rule = { startDate: '2026-01-15', frequency: 'monthly' as const, active: true, occurrences: 12 }

  it('starts new rules at 0 and keeps the counter when the schedule is unchanged', () => {
    expect(resolveOccurrences(null, rule, TODAY)).toBe(0)
    expect(resolveOccurrences(rule, { ...rule }, TODAY)).toBe(12)
  })

  it('resets to past occurrences when start date, frequency or activity changes', () => {
    const moved = resolveOccurrences(rule, { ...rule, startDate: '2026-06-01' }, TODAY)
    expect(moved).toBe(7)
    expect(nthOccurrence('2026-06-01', 'monthly', moved)).toBe('2027-01-01')
    expect(resolveOccurrences(rule, { ...rule, frequency: 'yearly' }, TODAY)).toBe(1)
    expect(resolveOccurrences({ ...rule, active: false, occurrences: 3 }, rule, TODAY)).toBe(12)
  })

  it('describes the next payment, ended and paused rules', () => {
    expect(recurringState({ ...rule, endDate: null })).toEqual({ kind: 'next', date: '2027-01-15' })
    expect(recurringState({ ...rule, endDate: '2026-12-31' })).toEqual({ kind: 'ended' })
    expect(recurringState({ ...rule, endDate: null, active: false })).toEqual({ kind: 'paused' })
  })
})

describe('validateRecurring', () => {
  const base: RecurringDraft = {
    amount: '9,99',
    description: 'Netflix',
    categoryId: 'entertainment',
    frequency: 'monthly',
    startDate: '2026-12-01',
    endDate: '',
    active: true,
  }
  it('requires a description and an end date not before the start', () => {
    expect(validateRecurring(base, TODAY)).toEqual({})
    expect(validateRecurring({ ...base, description: ' ' }, TODAY).description?.key).toBe('expenses:form.descriptionRequired')
    expect(validateRecurring({ ...base, endDate: '2026-11-30' }, TODAY).endDate?.key).toBe('expenses:recurring.form.endBeforeStart')
    expect(validateRecurring({ ...base, endDate: '2026-12-01' }, TODAY).endDate).toBeUndefined()
  })
})
