import { describe, expect, it } from 'vitest'
import { computeBudget } from './budget'
import { sum } from './money'
import { DEFAULT_CATEGORY_KEYS, DEFAULT_CATEGORY_SETUP, type BudgetInput } from './types'
import { applyWindfall, periodIncomeCents, splitWindfall } from './windfall'

const categories = DEFAULT_CATEGORY_KEYS.map((key) => ({ id: key, key, name: key, minCents: 0, ...DEFAULT_CATEGORY_SETUP[key] }))
const input = (regular: number, irregular: number, fixed: number): BudgetInput => ({
  incomes: [
    { id: 'salary', name: 'Mzda', amountCents: regular, frequency: 'monthly', kind: 'regular' },
    { id: 'gigs', name: 'Brigády', amountCents: irregular, frequency: 'monthly', kind: 'irregular' },
  ],
  fixed: [{ id: 'rent', name: 'Nájom', amountCents: fixed, frequency: 'monthly' }],
  savingsPct: 20,
  categories,
})

describe('splitWindfall', () => {
  it('covers unpaid fixed costs first, then splits 70 / 30 to the cent', () => {
    expect(splitWindfall(10_001, 2_000, 70)).toEqual({ surplusCents: 10_001, coveredFixedCents: 2_000, savingsCents: 5_601, spendingCents: 2_400 })
    expect(splitWindfall(1_500, 2_000, 70)).toEqual({ surplusCents: 1_500, coveredFixedCents: 1_500, savingsCents: 0, spendingCents: 0 })
  })

  it('supports any share from 0 to 100 % and clamps the rest', () => {
    expect(splitWindfall(10_000, 0, 0)).toMatchObject({ savingsCents: 0, spendingCents: 10_000 })
    expect(splitWindfall(10_000, 0, 100)).toMatchObject({ savingsCents: 10_000, spendingCents: 0 })
    expect(splitWindfall(10_000, 0, 150)).toMatchObject({ savingsCents: 10_000, spendingCents: 0 })
    expect(splitWindfall(-500, 0, 70)).toMatchObject({ surplusCents: 0, savingsCents: 0, spendingCents: 0 })
  })
})

describe('applyWindfall', () => {
  it('budgets only from the sure amount when nothing extra arrived', () => {
    const i = input(150_000, 30_000, 60_000)
    const base = computeBudget(i)
    const r = applyWindfall(i, base, 25_000, 70)
    expect(r.windfall.surplusCents).toBe(0)
    expect(r.savingsCents).toBe(base.savingsCents)
    expect(r.allocations).toEqual(base.allocations)
  })

  it('adds 70 % of the surplus to savings and 30 % to spending', () => {
    const i = input(150_000, 30_000, 60_000)
    const base = computeBudget(i)
    const r = applyWindfall(i, base, 40_000, 70)
    expect(r.windfall).toMatchObject({ surplusCents: 10_000, coveredFixedCents: 0, savingsCents: 7_000, spendingCents: 3_000 })
    expect(r.savingsCents).toBe(base.savingsCents + 7_000)
    expect(r.spendableCents).toBe(base.spendableCents + 3_000)
    expect(sum(r.allocations.map((a) => a.limitCents))).toBe(r.spendableCents)
    expect(r.fixedCents + r.savingsCents + r.spendableCents).toBe(periodIncomeCents(r))
  })

  it('pays fixed costs the sure income does not cover before anything else', () => {
    const i = input(50_000, 10_000, 70_000)
    const base = computeBudget(i)
    expect(base.status).toBe('deficit')
    const partial = applyWindfall(i, base, 15_000, 70)
    expect(partial.windfall.coveredFixedCents).toBe(5_000)
    expect(partial.status).toBe('deficit')
    expect(partial.savingsCents).toBe(0)
    const full = applyWindfall(i, base, 30_000, 70)
    expect(full.windfall).toMatchObject({ surplusCents: 20_000, coveredFixedCents: 10_000, savingsCents: 7_000, spendingCents: 3_000 })
    expect(full.status).toBe('ok')
    expect(full.fixedCents + full.savingsCents + sum(full.allocations.map((a) => a.limitCents))).toBe(periodIncomeCents(full))
  })
})
