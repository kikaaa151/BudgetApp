import { describe, expect, it } from 'vitest'
import { goalProgress, simulate } from './simulate'
import { spendingTrend } from './trend'
import { DEFAULT_CATEGORY_KEYS, DEFAULT_CATEGORY_SETUP, type BudgetInput } from './types'

const input: BudgetInput = {
  incomes: [{ id: 'i', name: 'Mzda', amountCents: 200_000, frequency: 'monthly', kind: 'regular' }],
  fixed: [{ id: 'f', name: 'Nájom', amountCents: 80_000, frequency: 'monthly' }],
  savingsPct: 20,
  categories: DEFAULT_CATEGORY_KEYS.map((key) => ({ id: key, name: key, minCents: 0, ...DEFAULT_CATEGORY_SETUP[key] })),
}

describe('simulate', () => {
  it('shows the effect of a different savings rate, computed from income', () => {
    const r = simulate(input, { savingsPct: 30 })
    expect(r.scenario.savingsCents).toBe(60_000)
    expect(r.savingsDiffCents).toBe(20_000)
    expect(r.spendableDiffCents).toBe(-20_000)
  })

  it('shows the effect of an income change in both directions', () => {
    expect(simulate(input, { incomeDeltaCents: 10_000 }).savingsDiffCents).toBe(2_000)
    const drop = simulate(input, { incomeDeltaCents: -250_000 })
    expect(drop.scenario.status).toBe('deficit')
    expect(drop.scenario.incomeCents).toBe(0)
  })
})

describe('goalProgress', () => {
  it('computes required monthly saving and projection', () => {
    const g = goalProgress(120_000, 20_000, 24_000, '2026-12-27', '2027-06-27')
    expect(g.remainingCents).toBe(100_000)
    expect(g.monthsLeft).toBe(6)
    expect(g.requiredMonthlyCents).toBe(16_667)
    expect(g.onTrack).toBe(true)
    expect(g.projectedMonths).toBe(5)
  })

  it('handles completed goals and no savings', () => {
    expect(goalProgress(1_000, 2_000, 0, '2026-12-27').progressPct).toBe(100)
    expect(goalProgress(1_000, 0, 0, '2026-12-27').projectedMonths).toBeNull()
  })
})

describe('spendingTrend', () => {
  it('groups spending into the last 6 pay periods across the year boundary', () => {
    const trend = spendingTrend(
      [
        { amountCents: 1_000, date: '2027-01-01' },
        { amountCents: 2_000, date: '2027-01-02' },
        { amountCents: 500, date: '2026-07-01' },
      ],
      2,
      '2027-01-10',
    )
    expect(trend).toHaveLength(6)
    expect(trend[0]!.period.start).toBe('2026-08-02')
    expect(trend[4]!.spentCents).toBe(1_000)
    expect(trend[5]!.spentCents).toBe(2_000)
  })
})
