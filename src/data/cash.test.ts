import { describe, expect, it } from 'vitest'
import { dueItems } from '../core/cash'
import { periodFor } from '../core/period'
import { DEFAULT_CATEGORY_KEYS, DEFAULT_CATEGORY_SETUP } from '../core/types'
import { balanceLink, balances, defaultAccount } from './accounts'
import { materializeRecurring } from './materialize'
import { fixedPaymentRow } from './payments'
import { buildDashboard } from './selectors'
import { emptyData, type AppData, type FixedPaymentRow } from './types'

const today = '2026-12-27'
const asOf = '2026-12-27T08:00:00.000Z'
const now = '2026-12-27T09:30:00.000Z'

function scenario(): AppData {
  const data = emptyData()
  data.profile = { payday: 2, savingsPct: 20, windfallSavingsPct: 70, onboardingDone: true, language: 'sk', createdAt: asOf, updatedAt: asOf }
  data.income_sources = [{ id: 'salary', updatedAt: asOf, name: 'Mzda', amountCents: 200_000, frequency: 'monthly', kind: 'regular' }]
  data.fixed_expenses = [{ id: 'rent', updatedAt: asOf, name: 'Nájom', amountCents: 65_000, frequency: 'monthly', dueDay: 30, dueMonth: null }]
  data.categories = DEFAULT_CATEGORY_KEYS.map((key) => ({ id: key, key, updatedAt: asOf, name: key, minCents: 0, ...DEFAULT_CATEGORY_SETUP[key] }))
  data.accounts = [{ id: 'bank', updatedAt: asOf, name: 'Účet', kind: 'bank', balanceCents: 10_000, asOf }]
  return data
}

const upsert = (rows: FixedPaymentRow[], row: FixedPaymentRow) => [...rows.filter((r) => r.id !== row.id), row]

describe('cash on the dashboard', () => {
  it('account 100 €, unpaid rent 650 € due before payday → can spend 0 €, 550 € missing', () => {
    const d = buildDashboard(scenario(), today)
    expect(d.cash!.forecast).toMatchObject({ balanceCents: 10_000, unpaidFixedCents: 65_000, availableCents: 0, shortfallCents: 55_000 })
    expect(d.todayCents).toBe(0)
    expect(d.pace.dailyCents).toBeGreaterThan(0)
  })

  it('marking paid subtracts once, marking again changes nothing, un-marking restores', () => {
    const data = scenario()
    const item = dueItems(data.fixed_expenses, [], periodFor(today, 2), today)[0]!
    const paid = fixedPaymentRow(item, data.accounts, today, now)
    data.fixed_payments = upsert(data.fixed_payments, paid)
    data.fixed_payments = upsert(data.fixed_payments, fixedPaymentRow(item, data.accounts, today, '2026-12-27T10:00:00.000Z'))
    expect(data.fixed_payments).toHaveLength(1)
    expect(balances(data).get('bank')).toBe(10_000 - 65_000)
    const d = buildDashboard(data, today)
    expect(d.cash!.forecast).toMatchObject({ unpaidFixedCents: 0, shortfallCents: 55_000 })
    data.fixed_payments = []
    expect(balances(data).get('bank')).toBe(10_000)
  })

  it('payments marked as already paid when the balance is first entered are not subtracted', () => {
    const data = scenario()
    const item = dueItems(data.fixed_expenses, [], periodFor(today, 2), today)[0]!
    data.fixed_payments = [fixedPaymentRow(item, data.accounts, today, now, { alreadyInBalance: true })]
    expect(balances(data).get('bank')).toBe(10_000)
    expect(buildDashboard(data, today).cash!.forecast).toMatchObject({ unpaidFixedCents: 0, availableCents: 10_000, shortfallCents: 0 })
  })

  it('a bank CSV row for the rent dated before the balance was entered is not subtracted again', () => {
    const data = scenario()
    const item = dueItems(data.fixed_expenses, [], periodFor(today, 2), today)[0]!
    data.fixed_payments = [fixedPaymentRow(item, data.accounts, '2026-12-26', now, { mode: 'statement' })]
    expect(balances(data).get('bank')).toBe(10_000)
    data.fixed_payments = upsert(data.fixed_payments, fixedPaymentRow(item, data.accounts, '2026-12-26', now, { mode: 'statement' }))
    expect(data.fixed_payments).toHaveLength(1)
  })

  it('carries over unpaid payments from the previous period, but only those due after tracking started', () => {
    const data = scenario()
    data.profile = { ...data.profile!, payday: 1 }
    data.fixed_expenses = [{ ...data.fixed_expenses[0]!, dueDay: 28 }]
    data.accounts = [{ ...data.accounts[0]!, balanceCents: 100_000, asOf: '2027-01-03T08:00:00.000Z', createdAt: '2026-12-20T08:00:00.000Z' }]
    const d = buildDashboard(data, '2027-01-03')
    expect(d.cash!.items.map((i) => [i.dueDate, i.overdue])).toEqual([
      ['2026-12-28', true],
      ['2027-01-28', false],
    ])
    expect(d.cash!.forecast.unpaidFixedCents).toBe(130_000)
    data.accounts = [{ ...data.accounts[0]!, createdAt: '2026-12-29T08:00:00.000Z' }]
    expect(buildDashboard(data, '2027-01-03').cash!.items.map((i) => i.dueDate)).toEqual(['2027-01-28'])
  })

  it('a savings account is shown apart and does not change what can be spent', () => {
    const data = scenario()
    data.accounts = [...data.accounts, { id: 'save', updatedAt: asOf, name: 'Sporiaci', kind: 'savings', balanceCents: 500_000, asOf }]
    const without = buildDashboard(scenario(), today)
    const d = buildDashboard(data, today)
    expect(d.cash!.totalBalanceCents).toBe(10_000)
    expect(d.cash!.savingsBalanceCents).toBe(500_000)
    expect(d.cash!.forecast).toEqual(without.cash!.forecast)
    expect(d.todayCents).toBe(without.todayCents)
  })

  it('only savings accounts → no cash forecast, the plan alone decides', () => {
    const data = scenario()
    data.accounts = [{ id: 'save', updatedAt: asOf, name: 'Sporiaci', kind: 'savings', balanceCents: 500_000, asOf }]
    const d = buildDashboard(data, today)
    expect(d.cash).toBeNull()
    expect(d.todayCents).toBe(d.pace.dailyCents)
  })

  it('the default account is never a savings account', () => {
    const savings = { id: 'save', updatedAt: asOf, name: 'Sporiaci', kind: 'savings' as const, balanceCents: 1, asOf }
    const cash = { ...savings, id: 'cash', kind: 'cash' as const }
    const bank = { ...savings, id: 'bank', kind: 'bank' as const }
    expect(defaultAccount([savings, cash, bank])?.id).toBe('bank')
    expect(defaultAccount([savings, cash])?.id).toBe('cash')
    expect(defaultAccount([savings])).toBeUndefined()
    expect(balanceLink([savings], today, now)).toEqual({ accountId: null, balanceAt: null })
  })

  it('a manual expense today is subtracted once; one dated before the balance day is already in it', () => {
    const data = scenario()
    const base = { updatedAt: now, description: 'Lidl', categoryId: 'food', source: 'manual' as const, recurringId: null, importHash: null }
    data.expenses = [
      { ...base, id: 'e1', amountCents: 2_350, spentOn: today, ...balanceLink(data.accounts, today, now) },
      { ...base, id: 'e2', amountCents: 1_000, spentOn: '2026-12-20', ...balanceLink(data.accounts, '2026-12-20', now) },
    ]
    expect(balances(data).get('bank')).toBe(10_000 - 2_350)
  })

  it('recurring payments are subtracted only for occurrences after the balance day, and only once', () => {
    const data = scenario()
    data.recurring_payments = [
      { id: 'spotify', updatedAt: asOf, amountCents: 1_099, description: 'Spotify', categoryId: 'entertainment', frequency: 'monthly', startDate: '2026-11-27', endDate: null, occurrences: 0, active: true },
    ]
    const first = materializeRecurring(data, '2026-12-28', now)
    expect(first.expenses.map((e) => [e.spentOn, e.balanceAt !== null])).toEqual([
      ['2026-11-27', false],
      ['2026-12-27', false],
    ])
    data.expenses = first.expenses
    data.recurring_payments = first.recurring
    const later = materializeRecurring(data, '2027-01-27', '2027-01-27T07:00:00.000Z')
    expect(later.expenses.map((e) => [e.spentOn, e.balanceAt !== null])).toEqual([['2027-01-27', true]])
    data.expenses = [...data.expenses, ...later.expenses]
    expect(materializeRecurring({ ...data, recurring_payments: later.recurring }, '2027-01-27', 'x').expenses).toHaveLength(0)
    expect(balances(data).get('bank')).toBe(10_000 - 1_099)
  })
})
