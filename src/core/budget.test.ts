import { describe, expect, it } from 'vitest'
import { computeBudget, monthlyFixed, monthlyIncome } from './budget'
import { sum } from './money'
import { DEFAULT_CATEGORY_KEYS, DEFAULT_CATEGORY_SETUP, type BudgetInput, type CategoryConfig } from './types'

const categories = (mins: Partial<Record<string, number>> = {}): CategoryConfig[] =>
  DEFAULT_CATEGORY_KEYS.map((key) => ({
    id: key,
    key,
    name: key,
    minCents: mins[key] ?? 0,
    ...DEFAULT_CATEGORY_SETUP[key],
  }))

const input = (income: number, fixed: number, savingsPct: number, cats = categories()): BudgetInput => ({
  incomes: income ? [{ id: 'i', name: 'Mzda', amountCents: income, frequency: 'monthly', kind: 'regular' }] : [],
  fixed: fixed ? [{ id: 'f', name: 'Nájom', amountCents: fixed, frequency: 'monthly' }] : [],
  savingsPct,
  categories: cats,
})

function expectConsistent(r: ReturnType<typeof computeBudget>) {
  for (const a of r.allocations) expect(a.limitCents).toBeGreaterThanOrEqual(0)
  expect(r.savingsCents).toBeGreaterThanOrEqual(0)
  expect(r.spendableCents).toBeGreaterThanOrEqual(0)
  expect(sum(r.allocations.map((a) => a.limitCents))).toBe(r.spendableCents)
  if (r.status !== 'deficit') expect(r.savingsCents + r.spendableCents).toBe(r.availableCents)
}

describe('computeBudget', () => {
  it('computes savings as a percentage of income', () => {
    const r = computeBudget(input(200_000, 80_000, 20))
    expect(r.status).toBe('ok')
    expect(r.availableCents).toBe(120_000)
    expect(r.savingsCents).toBe(40_000)
    expect(r.spendableCents).toBe(80_000)
    expect(r.fixedCents + r.savingsCents + r.spendableCents).toBe(r.incomeCents)
    expectConsistent(r)
  })

  it('handles zero income without negative limits', () => {
    const r = computeBudget(input(0, 0, 20))
    expect(r.status).toBe('deficit')
    expect(r.savingsCents).toBe(0)
    expect(r.allocations.every((a) => a.limitCents === 0)).toBe(true)
    expectConsistent(r)
  })

  it('reports a deficit when fixed costs exceed income', () => {
    const r = computeBudget(input(100_000, 130_000, 20))
    expect(r.status).toBe('deficit')
    expect(r.shortfallCents).toBe(30_000)
    expect(r.suggestions).toContainEqual({ kind: 'reduce_fixed', cents: 30_000 })
    expectConsistent(r)
  })

  it('supports 0 % savings', () => {
    const r = computeBudget(input(150_000, 50_000, 0))
    expect(r.savingsCents).toBe(0)
    expect(r.spendableCents).toBe(100_000)
    expectConsistent(r)
  })

  it('supports 80 % savings and clamps higher requests', () => {
    const r = computeBudget(input(150_000, 0, 80))
    expect(r.savingsCents).toBe(120_000)
    expect(r.spendableCents).toBe(30_000)
    expect(computeBudget(input(150_000, 50_000, 95)).requestedSavingsPct).toBe(80)
    expect(computeBudget(input(150_000, 50_000, -5)).savingsPct).toBe(0)
    expectConsistent(r)
  })

  it('caps 80 % when fixed costs leave less than that, never going negative', () => {
    const r = computeBudget(input(150_000, 50_000, 80))
    expect(r.status).toBe('reduced_savings')
    expect(r.maxSavingsPct).toBe(66)
    expect(r.savingsCents).toBe(99_000)
    expect(r.spendableCents).toBe(1_000)
    expect(r.suggestions.some((s) => s.kind === 'reduce_minimums')).toBe(false)
    expectConsistent(r)
  })

  it('keeps limits exact to the cent with awkward amounts', () => {
    for (const income of [100_001, 123_457, 99_999, 250_033]) {
      for (const pct of [0, 7, 13, 33, 80]) {
        expectConsistent(computeBudget(input(income, 31_337, pct)))
      }
    }
  })

  it('respects category minimums before weights', () => {
    const r = computeBudget(input(200_000, 100_000, 30, categories({ food: 40_000, health: 5_000 })))
    const food = r.allocations.find((a) => a.categoryId === 'food')!
    expect(food.limitCents).toBeGreaterThanOrEqual(40_000)
    expectConsistent(r)
  })

  it('weights higher priority categories more', () => {
    const r = computeBudget(input(200_000, 100_000, 0))
    const get = (id: string) => r.allocations.find((a) => a.categoryId === id)!.limitCents
    expect(get('food')).toBeGreaterThan(get('entertainment'))
    expect(get('health')).toBeGreaterThan(get('clothing'))
  })

  it('lowers savings to the maximum feasible percentage and explains why', () => {
    const r = computeBudget(input(200_000, 100_000, 50, categories({ food: 60_000 })))
    expect(r.status).toBe('reduced_savings')
    expect(r.requestedSavingsPct).toBe(50)
    expect(r.maxSavingsPct).toBe(20)
    expect(r.savingsPct).toBe(20)
    expect(r.savingsCents).toBe(40_000)
    expect(r.shortfallCents).toBe(60_000)
    expect(r.suggestions).toContainEqual({ kind: 'lower_savings', pct: 20 })
    expect(r.suggestions).toContainEqual({ kind: 'reduce_minimums', cents: 60_000 })
    expect(r.suggestions).toContainEqual({ kind: 'reduce_fixed', cents: 60_000 })
    expect(r.suggestions).toContainEqual({ kind: 'increase_income', cents: 120_000 })
    expectConsistent(r)
  })

  it('suggested income increase is the smallest one that makes the requested % feasible', () => {
    const base = input(200_123, 100_007, 33, categories({ food: 70_001 }))
    const r = computeBudget(base)
    const extra = r.suggestions.find((s) => s.kind === 'increase_income')!
    if (extra.kind !== 'increase_income') throw new Error()
    const withIncome = (cents: number) => computeBudget({ ...base, incomes: [{ ...base.incomes[0]!, amountCents: 200_123 + cents }] })
    expect(withIncome(extra.cents).savingsPct).toBe(33)
    expect(withIncome(extra.cents - 1).savingsPct).toBeLessThan(33)
  })

  it('scales minimums down when even 0 % savings cannot cover them', () => {
    const r = computeBudget(input(100_000, 90_000, 10, categories({ food: 8_000, transport: 4_000 })))
    expect(r.status).toBe('below_minimums')
    expect(r.savingsPct).toBe(0)
    expect(r.shortfallCents).toBe(2_000)
    expectConsistent(r)
  })

  it('distributes everything to priority factors when shares are zero', () => {
    const cats = categories().map((c) => ({ ...c, baseShare: 0 }))
    expectConsistent(computeBudget(input(100_000, 0, 10, cats)))
  })

  it('rejects invalid amounts', () => {
    expect(() => computeBudget(input(-1, 0, 10))).toThrow()
    expect(() => computeBudget(input(10.5, 0, 10))).toThrow()
  })
})

describe('monthly normalisation', () => {
  it('spreads yearly items over 12 months conservatively', () => {
    expect(monthlyIncome([{ id: 'a', name: '', amountCents: 100_001, frequency: 'yearly', kind: 'irregular' }])).toBe(
      8_333,
    )
    expect(monthlyFixed([{ id: 'b', name: '', amountCents: 100_001, frequency: 'yearly' }])).toBe(8_334)
  })
})
