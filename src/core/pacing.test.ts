import { describe, expect, it } from 'vitest'
import { sum } from './money'
import { alertFor, canAfford, computePace, rebalance, type Expense } from './pacing'
import { periodFor } from './period'
import type { Priority } from './types'

const period = periodFor('2027-01-10', 2)
const priorities = new Map<string, Priority>([
  ['food', 'high'],
  ['transport', 'medium'],
  ['fun', 'low'],
  ['clothes', 'low'],
])
const allocations = [
  { categoryId: 'food', limitCents: 30_000 },
  { categoryId: 'transport', limitCents: 10_000 },
  { categoryId: 'fun', limitCents: 6_000 },
  { categoryId: 'clothes', limitCents: 4_000 },
]
const exp = (categoryId: string, amountCents: number, date = '2027-01-05'): Expense => ({
  categoryId,
  amountCents,
  date,
})

describe('alertFor', () => {
  it('warns at 80 %, marks a used-up limit and flags overspending', () => {
    expect(alertFor(0, 0)).toBe('none')
    expect(alertFor(79, 100)).toBe('none')
    expect(alertFor(80, 100)).toBe('warning')
    expect(alertFor(100, 100)).toBe('exhausted')
    expect(alertFor(101, 100)).toBe('exceeded')
    expect(alertFor(1, 0)).toBe('exceeded')
    expect(alertFor(0, 0, 5_000)).toBe('exhausted')
  })
})

describe('computePace', () => {
  it('derives daily and weekly limits from remaining money', () => {
    const pace = computePace(allocations, priorities, [exp('food', 5_000)], period, '2027-01-02')
    expect(pace.daysLeft).toBe(31)
    expect(pace.totalRemainingCents).toBe(45_000)
    expect(pace.dailyCents).toBe(Math.floor(45_000 / 31))
    expect(pace.weeklyCents).toBe(Math.floor((45_000 * 7) / 31))
  })

  it('ignores expenses outside the period', () => {
    const pace = computePace(allocations, priorities, [exp('food', 5_000, '2027-02-02')], period, '2027-01-10')
    expect(pace.totalSpentCents).toBe(0)
  })

  it('covers overspending from low priority categories first, keeping totals exact', () => {
    const pace = computePace(allocations, priorities, [exp('food', 33_000), exp('fun', 1_000)], period, '2027-01-10')
    const byId = Object.fromEntries(pace.categories.map((c) => [c.categoryId, c]))
    expect(pace.uncoveredOverspendCents).toBe(0)
    expect(byId.food!.adjustedLimitCents).toBe(33_000)
    expect(byId.transport!.adjustedLimitCents).toBe(10_000)
    expect(byId.fun!.adjustedLimitCents + byId.clothes!.adjustedLimitCents).toBe(7_000)
    expect(sum(pace.categories.map((c) => c.adjustedLimitCents))).toBe(50_000)
    expect(byId.food!.alert).toBe('exhausted')
    expect(byId.food!.originalOverspentCents).toBe(3_000)
  })

  it('computes alerts and usage from the adjusted limit so drained donors never look fine', () => {
    const pace = computePace(allocations, priorities, [exp('food', 40_000)], period, '2027-01-10')
    const byId = Object.fromEntries(pace.categories.map((c) => [c.categoryId, c]))
    expect(byId.fun!.adjustedLimitCents).toBe(0)
    expect(byId.fun!.spentCents).toBe(0)
    expect(byId.fun!.usedPct).toBe(100)
    expect(byId.fun!.alert).toBe('exhausted')
    expect(byId.clothes!.alert).toBe('exhausted')
    const partial = computePace(allocations, priorities, [exp('food', 33_000), exp('fun', 3_000)], period, '2027-01-10')
    const fun = partial.categories.find((c) => c.categoryId === 'fun')!
    expect(fun.usedPct).toBe(Math.round((3_000 * 100) / fun.adjustedLimitCents))
    expect(fun.alert).toBe(fun.usedPct >= 80 ? 'warning' : 'none')
    expect(fun.usedPct).toBeGreaterThan(50)
  })

  it('falls back to medium priority and reports what stays uncovered', () => {
    const pace = computePace(allocations, priorities, [exp('food', 52_000)], period, '2027-01-10')
    expect(pace.uncoveredOverspendCents).toBe(2_000)
    expect(pace.categories.every((c) => c.remainingCents >= 0)).toBe(true)
    expect(pace.totalRemainingCents).toBe(0)
    expect(pace.dailyCents).toBe(0)
  })

  it('never takes from donors below what they already spent', () => {
    const { adjusted } = rebalance([
      { categoryId: 'a', priority: 'high', limitCents: 100, spentCents: 300 },
      { categoryId: 'b', priority: 'low', limitCents: 500, spentCents: 450 },
      { categoryId: 'c', priority: 'low', limitCents: 200, spentCents: 50 },
    ])
    expect(adjusted.get('b')).toBeGreaterThanOrEqual(450)
    expect(adjusted.get('c')).toBeGreaterThanOrEqual(50)
    expect(adjusted.get('a')).toBe(300)
  })

  it('returns zero limits after the period ended', () => {
    const pace = computePace(allocations, priorities, [], period, '2027-02-05')
    expect(pace.daysLeft).toBe(0)
    expect(pace.dailyCents).toBe(0)
  })
})

describe('canAfford', () => {
  const pace = computePace(allocations, priorities, [], period, '2027-01-02')
  it('answers yes, tight or no', () => {
    expect(canAfford(pace, 1_000).verdict).toBe('yes')
    expect(canAfford(pace, 20_000).verdict).toBe('tight')
    expect(canAfford(pace, 60_000).verdict).toBe('no')
    expect(canAfford(pace, 7_000, 'fun').verdict).toBe('no')
  })
})
