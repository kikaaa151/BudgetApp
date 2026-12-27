import { describe, expect, it } from 'vitest'
import { buildDemoData } from '../data/demo'
import { buildDashboard } from '../data/selectors'
import { computeBudget, monthlyFixed, monthlyIncome } from './budget'
import { sum } from './money'
import { sortByUsage } from './pacing'
import { essentialMonthlyCents, recommendedReserveMonths, reserveTargetCents, splitSavings } from './savings'
import { DEFAULT_CATEGORY_KEYS, DEFAULT_CATEGORY_SETUP, type BudgetInput } from './types'
import { applyWindfall, periodIncomeCents } from './windfall'

describe('splitSavings', () => {
  const goals = [
    { id: 'reserve', kind: 'reserve' as const, targetCents: 600_000, savedCents: 50_000, targetDate: null },
    { id: 'trip', kind: 'goal' as const, targetCents: 120_000, savedCents: 0, targetDate: '2027-07-01' },
    { id: 'bike', kind: 'goal' as const, targetCents: 50_000, savedCents: 0, targetDate: null },
  ]
  const byId = (split: ReturnType<typeof splitSavings>) => Object.fromEntries(split.allocations.map((a) => [a.goalId, a]))

  it('fills a 1-month mini reserve first, then dated goals, then the rest of the reserve, then other goals', () => {
    const essential = 80_000
    const first = byId(splitSavings(40_000, goals, '2026-12-27', essential))
    expect(first.reserve!.cents).toBe(30_000)
    expect(first.trip!.cents).toBe(10_000)
    expect(first.trip!.status).toBe('behind')
    expect(first.trip!.shortfallCents).toBe(10_000)

    const more = byId(splitSavings(60_000, goals, '2026-12-27', essential))
    expect(more.reserve!.cents).toBe(40_000)
    expect(more.trip!.cents).toBe(20_000)
    expect(more.trip!.status).toBe('on_track')
    expect(more.bike!.cents).toBe(0)

    const reserveFull = goals.map((g) => (g.kind === 'reserve' ? { ...g, savedCents: g.targetCents } : g))
    const rest = byId(splitSavings(60_000, reserveFull, '2026-12-27', essential))
    expect(rest.trip!.cents).toBe(20_000)
    expect(rest.bike!.cents).toBe(40_000)
    expect(rest.reserve!.status).toBe('done')
  })

  it('shows when a deadline cannot be met and when the goal would be reached instead', () => {
    const split = byId(splitSavings(10_000, goals, '2026-12-27', 0))
    expect(split.trip!.status).toBe('behind')
    expect(split.trip!.requiredCents).toBe(20_000)
    expect(split.trip!.projectedDate).toBe('2027-12-27')
    expect(byId(splitSavings(0, goals, '2026-12-27', 0)).trip!.projectedDate).toBeNull()
  })

  it('never gives more than a goal still needs and keeps the rest unassigned', () => {
    const done = goals.map((g) => ({ ...g, savedCents: g.targetCents - 100 }))
    const split = splitSavings(10_000, done, '2026-12-27', 80_000)
    expect(split.allocations.map((a) => a.cents)).toEqual([100, 100, 100])
    expect(split.unassignedCents).toBe(9_700)
  })

  it('always adds up to the savings amount', () => {
    for (const savings of [0, 1, 5_000, 33_333, 999_999]) {
      const split = splitSavings(savings, goals, '2026-12-27', 77_777)
      expect(sum(split.allocations.map((a) => a.cents)) + split.unassignedCents).toBe(savings)
    }
  })
})

describe('reserve', () => {
  it('is based on essential spending (fixed + food, transport, health), not income', () => {
    const categories = DEFAULT_CATEGORY_KEYS.map((key) => ({ id: key, key }))
    const allocations = DEFAULT_CATEGORY_KEYS.map((key, i) => ({ categoryId: key, limitCents: (i + 1) * 1_000 }))
    expect(essentialMonthlyCents(50_000, allocations, categories)).toBe(50_000 + 1_000 + 2_000 + 4_000)
    expect(reserveTargetCents(57_000, 3)).toBe(171_000)
    expect(recommendedReserveMonths(false)).toBe(3)
    expect(recommendedReserveMonths(true)).toBe(6)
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

  it('demo dashboard: budget, windfall, adjusted limits and savings split all add up', () => {
    const d = buildDashboard(buildDemoData('2026-12-27'), '2026-12-27')
    const { budget, pace, savings } = d
    expect(budget.incomeCents).toBe(215_000)
    expect(budget.fixedCents).toBe(82_799)
    expect(budget.windfall).toMatchObject({ receivedCents: 24_500, expectedCents: 17_000, surplusCents: 7_500, coveredFixedCents: 0, savingsCents: 5_250, spendingCents: 2_250 })
    expect(budget.savingsCents).toBe(43_000 + 5_250)
    expect(budget.fixedCents + budget.savingsCents + sum(budget.allocations.map((a) => a.limitCents))).toBe(
      periodIncomeCents(budget),
    )
    expect(sum(pace.categories.map((c) => c.adjustedLimitCents))).toBe(budget.spendableCents)
    expect(pace.totalRemainingCents).toBe(budget.spendableCents - pace.totalSpentCents)
    expect(sum(savings.allocations.map((a) => a.cents)) + savings.unassignedCents).toBe(budget.savingsCents)
    expect(d.goals.find((g) => g.kind === 'reserve')!.targetCents).toBe(d.essentialMonthlyCents * 6)
    expect(d.categoriesByUsage[0]!.alert).toBe('exhausted')
    expect(d.categoriesByUsage[0]!.originalOverspentCents).toBeGreaterThan(0)
  })

  it('income + windfall = fixed + savings + limits for random budgets and receipts', () => {
    let s = 11
    const rnd = (max: number) => {
      s = (s * 1_103_515_245 + 12_345) % 2_147_483_648
      return Math.floor((s / 2_147_483_648) * max)
    }
    for (let n = 0; n < 300; n++) {
      const input: BudgetInput = {
        incomes: [
          { id: 'a', name: '', amountCents: rnd(300_000), frequency: 'monthly', kind: 'regular' },
          { id: 'b', name: '', amountCents: rnd(80_000), frequency: 'monthly', kind: 'irregular' },
        ],
        fixed: [{ id: 'c', name: '', amountCents: rnd(250_000), frequency: 'monthly' }],
        savingsPct: rnd(81),
        categories: DEFAULT_CATEGORY_KEYS.map((key) => ({ id: key, name: key, minCents: rnd(4) === 0 ? rnd(30_000) : 0, ...DEFAULT_CATEGORY_SETUP[key] })),
      }
      const r = applyWindfall(input, computeBudget(input), rnd(200_000), rnd(101))
      expect(r.savingsCents).toBeGreaterThanOrEqual(0)
      expect(r.allocations.every((a) => a.limitCents >= 0)).toBe(true)
      if (r.status !== 'deficit') {
        expect(r.fixedCents + r.savingsCents + sum(r.allocations.map((a) => a.limitCents))).toBe(periodIncomeCents(r))
      }
    }
  })
})
