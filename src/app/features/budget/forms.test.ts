import { describe, expect, it } from 'vitest'
import { DEFAULT_CATEGORY_KEYS } from '../../../core/types'
import {
  buildDefaultCategories,
  categoryUsage,
  clampPayday,
  incomeFields,
  incomeType,
  validateAmount,
  validateBalance,
  validateName,
  validateNote,
  validateReceiptDate,
  validateSaved,
  validateTargetDate,
  usefulSuggestions,
} from './forms'

describe('validateReceiptDate', () => {
  it('accepts today and dates up to a year back', () => {
    expect(validateReceiptDate('2026-12-27', '2026-12-27')).toEqual({ ok: true, value: '2026-12-27' })
    expect(validateReceiptDate('2025-12-26', '2026-12-27').ok).toBe(true)
  })
  it('rejects empty, invalid, future and too old dates', () => {
    expect(validateReceiptDate('', '2026-12-27')).toEqual({ ok: false, error: 'required' })
    expect(validateReceiptDate('2026-02-30', '2026-12-27')).toEqual({ ok: false, error: 'date' })
    expect(validateReceiptDate('2026-12-28', '2026-12-27')).toEqual({ ok: false, error: 'dateFuture' })
    expect(validateReceiptDate('2025-12-25', '2026-12-27')).toEqual({ ok: false, error: 'dateTooOld' })
  })
})

describe('validateNote', () => {
  it('is optional, trims and allows at most 200 chars', () => {
    expect(validateNote('  ')).toEqual({ ok: true, value: '' })
    expect(validateNote(' Peter,  4 h ')).toEqual({ ok: true, value: 'Peter, 4 h' })
    expect(validateNote('a'.repeat(200)).ok).toBe(true)
    expect(validateNote('a'.repeat(201))).toEqual({ ok: false, error: 'noteTooLong' })
  })
})

describe('validateName', () => {
  it('trims and collapses whitespace', () => {
    expect(validateName('  Nájom   byt ')).toEqual({ ok: true, value: 'Nájom byt' })
  })
  it('requires a name of at most 100 chars', () => {
    expect(validateName('   ')).toEqual({ ok: false, error: 'required' })
    expect(validateName('a'.repeat(100)).ok).toBe(true)
    expect(validateName('a'.repeat(101))).toEqual({ ok: false, error: 'tooLong' })
  })
})

describe('validateBalance', () => {
  it('accepts zero and a leading minus (also the typographic one)', () => {
    expect(validateBalance('0')).toEqual({ ok: true, value: 0 })
    expect(validateBalance('-120,50')).toEqual({ ok: true, value: -12_050 })
    expect(validateBalance('−1 200')).toEqual({ ok: true, value: -120_000 })
  })
  it('rejects empty, invalid and too large balances', () => {
    expect(validateBalance(' ')).toEqual({ ok: false, error: 'required' })
    expect(validateBalance('abc')).toEqual({ ok: false, error: 'amount' })
    expect(validateBalance('-2000000')).toEqual({ ok: false, error: 'amountTooLarge' })
  })
})

describe('validateAmount', () => {
  it('parses Slovak formatted amounts to cents', () => {
    expect(validateAmount('1 234,50')).toEqual({ ok: true, value: 123_450 })
    expect(validateAmount('12.5 €')).toEqual({ ok: true, value: 1_250 })
  })
  it('rejects empty, invalid, zero, negative and too large amounts', () => {
    expect(validateAmount('')).toEqual({ ok: false, error: 'required' })
    expect(validateAmount('abc')).toEqual({ ok: false, error: 'amount' })
    expect(validateAmount('0')).toEqual({ ok: false, error: 'amountPositive' })
    expect(validateAmount('-5')).toEqual({ ok: false, error: 'amountPositive' })
    expect(validateAmount('1 000 000,00')).toEqual({ ok: true, value: 100_000_000 })
    expect(validateAmount('1 000 000,01')).toEqual({ ok: false, error: 'amountTooLarge' })
  })
  it('allows zero and empty when allowZero is set', () => {
    expect(validateAmount('', { allowZero: true })).toEqual({ ok: true, value: 0 })
    expect(validateAmount('0', { allowZero: true })).toEqual({ ok: true, value: 0 })
    expect(validateAmount('-1', { allowZero: true })).toEqual({ ok: false, error: 'amountNegative' })
  })
})

describe('validateTargetDate', () => {
  it('accepts empty or future dates only', () => {
    expect(validateTargetDate('', '2026-12-27')).toEqual({ ok: true, value: null })
    expect(validateTargetDate('2027-07-01', '2026-12-27')).toEqual({ ok: true, value: '2027-07-01' })
    expect(validateTargetDate('2026-12-27', '2026-12-27')).toEqual({ ok: false, error: 'datePast' })
    expect(validateTargetDate('2027-02-30', '2026-12-27')).toEqual({ ok: false, error: 'date' })
  })
})

describe('validateSaved', () => {
  it('does not allow saved amount above target', () => {
    expect(validateSaved('', 10_000)).toEqual({ ok: true, value: 0 })
    expect(validateSaved('100', 10_000)).toEqual({ ok: true, value: 10_000 })
    expect(validateSaved('100,01', 10_000)).toEqual({ ok: false, error: 'savedOverTarget' })
  })
})

describe('payday and income type', () => {
  it('clamps payday to 1–31', () => {
    expect(clampPayday(0)).toBe(1)
    expect(clampPayday(45)).toBe(31)
    expect(clampPayday(Number.NaN)).toBe(2)
  })
  it('maps income type both ways', () => {
    for (const type of ['regular', 'irregular', 'yearly'] as const) expect(incomeType(incomeFields(type))).toBe(type)
    expect(incomeType({ kind: 'irregular', frequency: 'yearly' })).toBe('yearly')
  })
})

describe('buildDefaultCategories', () => {
  it('creates all default categories with names and default setup', () => {
    let n = 0
    const rows = buildDefaultCategories((key) => `name-${key}`, () => `id-${n++}`)
    expect(rows.map((r) => r.key)).toEqual([...DEFAULT_CATEGORY_KEYS])
    expect(new Set(rows.map((r) => r.id)).size).toBe(DEFAULT_CATEGORY_KEYS.length)
    expect(rows[0]).toMatchObject({ name: 'name-food', priority: 'high', baseShare: 25, minCents: 0 })
  })
})

describe('usefulSuggestions', () => {
  it('drops "reduce minimums" when minimums are smaller than the shortfall', () => {
    const suggestions = [
      { kind: 'lower_savings', pct: 62 },
      { kind: 'reduce_minimums', cents: 31_600 },
      { kind: 'reduce_fixed', cents: 31_600 },
    ] as const
    expect(usefulSuggestions({ suggestions: [...suggestions], minimumsCents: 0 }).map((s) => s.kind)).toEqual(['lower_savings', 'reduce_fixed'])
    expect(usefulSuggestions({ suggestions: [...suggestions], minimumsCents: 40_000 })).toHaveLength(3)
  })
})

describe('categoryUsage', () => {
  const custom = { id: 'c1', key: undefined }
  it('allows deleting an unused custom category', () => {
    expect(categoryUsage(custom, [{ categoryId: 'x' }], [])).toEqual({ expenses: 0, recurring: 0, canDelete: true })
  })
  it('blocks deleting when expenses or recurring payments reference it', () => {
    expect(categoryUsage(custom, [{ categoryId: 'c1' }, { categoryId: 'c1' }], [])).toMatchObject({ expenses: 2, canDelete: false })
    expect(categoryUsage(custom, [], [{ categoryId: 'c1' }])).toMatchObject({ recurring: 1, canDelete: false })
  })
  it('never allows deleting a default category', () => {
    expect(categoryUsage({ id: 'c2', key: 'food' }, [], []).canDelete).toBe(false)
  })
})
