import { describe, expect, it } from 'vitest'
import { buildDemoData } from './demo'
import { fromDb, fromDbData, toCamel, toDb, toReplacePayload, toSnake } from './mapping'
import { TABLES, type AccountRow, type CategoryRow, type ExpenseRow, type Profile } from './types'

const expense: ExpenseRow = {
  id: 'e1',
  updatedAt: '2026-12-27T10:00:00.000Z',
  amountCents: 1240,
  description: 'Lidl',
  categoryId: 'c1',
  spentOn: '2026-12-27',
  source: 'manual',
  recurringId: null,
  importHash: null,
  accountId: null,
  balanceAt: null,
}

describe('mapping', () => {
  it('converts key case both ways', () => {
    expect(toSnake('windfallSavingsPct')).toBe('windfall_savings_pct')
    expect(toCamel('windfall_savings_pct')).toBe('windfallSavingsPct')
    expect(toCamel(toSnake('balanceAt'))).toBe('balanceAt')
  })

  it('maps a row to snake_case and back without loss', () => {
    const db = toDb('expenses', expense)
    expect(db).toEqual({
      id: 'e1',
      updated_at: '2026-12-27T10:00:00.000Z',
      amount_cents: 1240,
      description: 'Lidl',
      category_id: 'c1',
      spent_on: '2026-12-27',
      source: 'manual',
      recurring_id: null,
      import_hash: null,
      account_id: null,
      balance_at: null,
    })
    expect(fromDb('expenses', { ...db, user_id: 'u1', created_at: '2026-12-27T10:00:00+00:00' })).toEqual(expense)
  })

  it('normalizes Postgres timestamps so they compare as client stamps', () => {
    const row = fromDb('expenses', { ...toDb('expenses', expense), updated_at: '2026-12-27T10:00:00.123456+00:00', balance_at: '2026-12-27 11:00:00+01' })
    expect(row.updatedAt).toBe('2026-12-27T10:00:00.123Z')
    expect(row.balanceAt).toBe('2026-12-27T10:00:00.000Z')
  })

  it('keeps created_at only for accounts and the profile', () => {
    const account: AccountRow = { id: 'a1', updatedAt: 'x', name: 'Účet', kind: 'bank', balanceCents: 100, asOf: '2026-12-01T00:00:00.000Z', createdAt: '2026-12-01T00:00:00.000Z' }
    expect(toDb('accounts', account).created_at).toBe('2026-12-01T00:00:00.000Z')
    expect(toDb('accounts', { ...account, createdAt: undefined })).not.toHaveProperty('created_at')
    expect(fromDb('accounts', { ...toDb('accounts', account), user_id: 'u' })).toEqual(account)
    expect(toDb('goals', { id: 'g', createdAt: 'x' })).not.toHaveProperty('created_at')
  })

  it('maps the profile without user_id', () => {
    const profile: Profile = {
      payday: 2,
      savingsPct: 20,
      windfallSavingsPct: 70,
      onboardingDone: true,
      language: 'sk',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
    }
    const db = toDb('profiles', profile)
    expect(db).toEqual({
      payday: 2,
      savings_pct: 20,
      windfall_savings_pct: 70,
      onboarding_done: true,
      language: 'sk',
      created_at: '2026-12-01T00:00:00.000Z',
      updated_at: '2026-12-02T00:00:00.000Z',
    })
    expect(fromDb('profiles', { ...db, user_id: 'u1' })).toEqual(profile)
  })

  it('sends a missing category key as null and drops a null key', () => {
    const custom: CategoryRow = { id: 'c', updatedAt: 'x', name: 'Psy', priority: 'low', minCents: 0, baseShare: 5 }
    expect(toDb('categories', custom).key).toBeNull()
    expect(fromDb('categories', { ...toDb('categories', custom), user_id: 'u' })).toEqual(custom)
  })

  it('builds the replace_my_data payload for every table and round-trips demo data', () => {
    const data = buildDemoData('2026-12-27')
    const payload = toReplacePayload(data)
    expect(Object.keys(payload).sort()).toEqual(['profile', ...TABLES].sort())
    const json = JSON.stringify(payload)
    expect(json).not.toMatch(/user_id|[a-z][A-Z]\w*":/)
    const back = fromDbData(payload.profile as Record<string, unknown>, payload as never)
    expect(back).toEqual(data)
  })
})
