import { describe, expect, it } from 'vitest'
import {
  accountBalance,
  balanceEffectFor,
  cashForecast,
  dueDatesInPeriod,
  dueItems,
  matchFixedPayment,
  paymentId,
  type DueRule,
} from './cash'
import { periodFor } from './period'

const period = periodFor('2026-12-27', 2)
const rent: DueRule = { id: 'rent', amountCents: 65_000, frequency: 'monthly', dueDay: 28, dueMonth: null }

describe('due dates', () => {
  it('finds the due date inside a pay period that spans two months', () => {
    expect(dueDatesInPeriod(rent, period)).toEqual(['2026-12-28'])
    expect(dueDatesInPeriod({ ...rent, dueDay: 1 }, period)).toEqual(['2027-01-01'])
    expect(dueDatesInPeriod({ ...rent, dueDay: 2 }, period)).toEqual(['2026-12-02'])
  })

  it('clamps day 31 in short months and handles yearly payments', () => {
    expect(dueDatesInPeriod({ ...rent, dueDay: 31 }, periodFor('2027-02-10', 1))).toEqual(['2027-02-28'])
    expect(dueDatesInPeriod({ ...rent, frequency: 'yearly', dueDay: 15, dueMonth: 12 }, period)).toEqual(['2026-12-15'])
    expect(dueDatesInPeriod({ ...rent, frequency: 'yearly', dueDay: 15, dueMonth: 6 }, period)).toEqual([])
  })

  it('marks paid and overdue items', () => {
    const items = dueItems([rent, { ...rent, id: 'phone', amountCents: 1_299, dueDay: 10 }], [{ fixedId: 'phone', dueDate: '2026-12-10' }], period, '2026-12-27')
    expect(items).toEqual([
      { fixedId: 'phone', dueDate: '2026-12-10', amountCents: 1_299, paid: true, overdue: false },
      { fixedId: 'rent', dueDate: '2026-12-28', amountCents: 65_000, paid: false, overdue: false },
    ])
    expect(dueItems([{ ...rent, dueDay: 20 }], [], period, '2026-12-27')[0]!.overdue).toBe(true)
  })

  it('uses one deterministic id per fixed expense and due date', () => {
    expect(paymentId('rent', '2026-12-28')).toBe('rent:2026-12-28')
  })
})

describe('cash forecast', () => {
  it('account 100 €, unpaid rent 650 € before payday: can spend 0 €, 550 € missing', () => {
    const items = dueItems([rent], [], period, '2026-12-27')
    const cash = cashForecast(10_000, items, '2026-12-27', period)
    expect(cash).toEqual({ balanceCents: 10_000, unpaidFixedCents: 65_000, availableCents: 0, shortfallCents: 55_000, dailyCents: 0 })
  })

  it('splits what remains after unpaid payments over the days left', () => {
    const paid = dueItems([rent], [{ fixedId: 'rent', dueDate: '2026-12-28' }], period, '2026-12-27')
    expect(cashForecast(10_000, paid, '2026-12-27', period)).toMatchObject({ unpaidFixedCents: 0, availableCents: 10_000, dailyCents: Math.floor(10_000 / 6) })
    const unpaid = dueItems([rent], [], period, '2026-12-27')
    expect(cashForecast(70_000, unpaid, '2026-12-27', period)).toMatchObject({ availableCents: 5_000, shortfallCents: 0, dailyCents: 833 })
  })
})

describe('balance', () => {
  const account = { id: 'acc', balanceCents: 10_000, asOf: '2026-12-27T08:00:00.000Z' }

  it('subtracts each entry once, only when it started affecting the balance after the balance was entered', () => {
    const entries = [
      { accountId: 'acc', amountCents: -2_000, balanceAt: '2026-12-27T09:00:00.000Z' },
      { accountId: 'acc', amountCents: -65_000, balanceAt: null },
      { accountId: 'acc', amountCents: -500, balanceAt: '2026-12-26T20:00:00.000Z' },
      { accountId: 'cash', amountCents: -999, balanceAt: '2026-12-27T09:00:00.000Z' },
      { accountId: 'acc', amountCents: 12_000, balanceAt: '2026-12-27T10:00:00.000Z' },
    ]
    expect(accountBalance(account, entries)).toBe(10_000 - 2_000 + 12_000)
  })

  it('does not subtract imported or recurring entries dated on or before the balance date', () => {
    expect(balanceEffectFor('2026-12-26', account, 'now')).toBeNull()
    expect(balanceEffectFor('2026-12-27', account, 'now')).toBeNull()
    expect(balanceEffectFor('2026-12-28', account, 'now')).toBe('now')
    expect(balanceEffectFor('2026-12-28', undefined, 'now')).toBeNull()
  })

  it('re-entering the balance resets what counts', () => {
    const entries = [{ accountId: 'acc', amountCents: -2_000, balanceAt: '2026-12-27T09:00:00.000Z' }]
    expect(accountBalance({ ...account, balanceCents: 8_000, asOf: '2026-12-27T12:00:00.000Z' }, entries)).toBe(8_000)
  })
})

describe('matchFixedPayment', () => {
  const rules = [
    { ...rent, name: 'Nájom byt Ružinov' },
    { id: 'gym', amountCents: 65_000, frequency: 'monthly' as const, dueDay: 25, dueMonth: null, name: 'Permanentka posilňovňa' },
  ]
  const unpaid = dueItems(rules, [], period, '2026-12-20')

  it('matches an imported bank row to the unpaid fixed payment by amount and date', () => {
    expect(matchFixedPayment({ date: '2026-12-29', amountCents: 65_000, description: 'TRVALY PRIKAZ NAJOM BYT' }, rules, unpaid)?.fixedId).toBe('rent')
    expect(matchFixedPayment({ date: '2026-12-24', amountCents: 65_000, description: 'Platba' }, rules, unpaid)?.fixedId).toBe('gym')
    expect(matchFixedPayment({ date: '2026-12-28', amountCents: 64_999, description: 'najom' }, rules, unpaid)).toBeNull()
    expect(matchFixedPayment({ date: '2026-11-01', amountCents: 65_000, description: 'najom' }, rules, unpaid)).toBeNull()
  })
})
