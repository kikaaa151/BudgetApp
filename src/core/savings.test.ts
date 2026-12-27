import { describe, expect, it } from 'vitest'
import { buildDemoData } from '../data/demo'
import { buildDashboard } from '../data/selectors'
import { computeBudget, monthlyFixed, monthlyIncome } from './budget'
import { sum } from './money'
import { sortByUsage } from './pacing'
import { splitSavings } from './savings'
import { DEFAULT_CATEGORY_KEYS, DEFAULT_CATEGORY_SETUP, type BudgetInput } from './types'

describe('splitSavings', () => {
  const goals = [
    { id: 'reserve', kind: 'reserve' as const, targetCents: 600_000, savedCents: 214_000, targetDate: null },
    { id: 'trip', kind: 'goal' as const, targetCents: 120_000, savedCents: 0, targetDate: '2027-07-01' },
    { id: 'bike', kind: 'goal' as const, targetCents: 50_000, savedCents: 0, targetDate: null },
  ]

  it('funds dated goals first, then the reserve, then other goals', () => {
    const split = splitSavings(26_440, goals, '2026-12-27')
    expect(split.allocations).toEqual([
      { goalId: 'reserve', cents: 6_440, requiredCents: 0 },
      { goalId: 'trip', cents: 20_000, requiredCents: 20_000 },
      { goalId: 'bike', cents: 0, requiredCents: 0 },
    ])
    expect(split.unassignedCents).toBe(0)
  })

  it('never gives more than a goal still needs and keeps the rest unassigned', () => {
    const done = goals.map((g) => ({ ...g, savedCents: g.targetCents - 100 }))
    const split = splitSavings(10_000, done, '2026-12-27')
    expect(split.allocations.map((a) => a.cents)).toEqual([100, 100, 100])
    expect(split.unassignedCents).toBe(9_700)
  })

  it('shortchanges nothing when savings are smaller than required', () => {
    const split = splitSavings(5_000, goals, '2026-12-27')
    expect(split.allocations.find((a) => a.goalId === 'trip')!.cents).toBe(5_000)
    expect(sum(split.allocations.map((a) => a.cents)) + split.unassignedCents).toBe(5_000)
  })
})

describe('sortByUsage', () => {
  it('puts overspent first, then by share of the adjusted limit', () => {
    const sorted = sortByUsage([
      { id: 'a', spentCents: 50, usedPct: 50, overspentCents: 0 },
      { id: 'b', spentCents: 95, usedPct: 95, overspentCents: 0 },
      { id: 'c', spentCents: 300, usedPct: 150, overspentCents: 100 },
      { id: 'd', spentCents: 0, usedPct: 100, overspentCents: 0 },
      { id: 'e', spentCents: 0, usedPct: 0, overspentCents: 0 },
    ])
    expect(sorted.map((s) => s.id)).toEqual(['c', 'd', 'b', 'a', 'e'])
  })
})

describe('reconciliation to the cent', () => {
  function seeded(seed: number) {
    let s = seed
    return (max: number) => {
      s = (s * 1_103_515_245 + 12_345) % 2_147_483_648
      return Math.floor((s / 2_147_483_648) * max)
    }
  }

  it('income = fixed + savings + sum of limits for 500 random budgets', () => {
    const rnd = seeded(7)
    for (let n = 0; n < 500; n++) {
      const input: BudgetInput = {
        incomes: [
          { id: 'a', name: '', amountCents: rnd(500_000), frequency: 'monthly', kind: 'regular' },
          { id: 'b', name: '', amountCents: rnd(300_000), frequency: 'yearly', kind: 'irregular' },
        ],
        fixed: [
          { id: 'c', name: '', amountCents: rnd(150_000), frequency: 'monthly' },
          { id: 'd', name: '', amountCents: rnd(100_000), frequency: 'yearly' },
        ],
        savingsPct: rnd(81),
        categories: DEFAULT_CATEGORY_KEYS.map((key) => ({
          id: key,
          name: key,
          minCents: rnd(3) === 0 ? rnd(40_000) : 0,
          ...DEFAULT_CATEGORY_SETUP[key],
        })),
      }
      const r = computeBudget(input)
      const limits = sum(r.allocations.map((a) => a.limitCents))
      expect(r.incomeCents).toBe(monthlyIncome(input.incomes))
      expect(r.fixedCents).toBe(monthlyFixed(input.fixed))
      if (r.status === 'deficit') {
        expect(r.savingsCents + limits).toBe(0)
      } else {
        expect(r.fixedCents + r.savingsCents + limits).toBe(r.incomeCents)
      }
    }
  })

  it('demo dashboard: budget, adjusted limits and savings split all add up', () => {
    const d = buildDashboard(buildDemoData('2026-12-27'), '2026-12-27')
    const { budget, pace, savings } = d
    expect(budget.incomeCents).toBe(215_000)
    expect(budget.fixedCents).toBe(82_799)
    expect(budget.savingsCents).toBe(43_000)
    expect(budget.fixedCents + budget.savingsCents + sum(budget.allocations.map((a) => a.limitCents))).toBe(
      budget.incomeCents,
    )
    expect(sum(pace.categories.map((c) => c.adjustedLimitCents))).toBe(budget.spendableCents)
    expect(pace.totalRemainingCents).toBe(budget.spendableCents - pace.totalSpentCents)
    expect(sum(savings.allocations.map((a) => a.cents)) + savings.unassignedCents).toBe(budget.savingsCents)
    expect(d.categoriesByUsage[0]!.alert).toBe('exhausted')
    expect(d.categoriesByUsage[0]!.originalOverspentCents).toBeGreaterThan(0)
  })
})
