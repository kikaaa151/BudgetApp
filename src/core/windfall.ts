import { distribute, monthlyIncome, type BudgetResult, type BudgetStatus } from './budget'
import { percentOf, type Cents } from './money'
import type { BudgetInput } from './types'

export const DEFAULT_WINDFALL_SAVINGS_PCT = 70

export interface Windfall {
  receivedCents: Cents
  expectedCents: Cents
  surplusCents: Cents
  coveredFixedCents: Cents
  savingsCents: Cents
  spendingCents: Cents
}

export type PeriodBudget = BudgetResult & { windfall: Windfall }

export function splitWindfall(surplusCents: Cents, unpaidFixedCents: Cents, savingsSharePct: number): Omit<Windfall, 'receivedCents' | 'expectedCents'> {
  const surplus = Math.max(0, surplusCents)
  const coveredFixedCents = Math.min(surplus, Math.max(0, unpaidFixedCents))
  const rest = surplus - coveredFixedCents
  const share = Math.min(100, Math.max(0, Math.round(savingsSharePct)))
  const savingsCents = percentOf(rest, share)
  return { surplusCents: surplus, coveredFixedCents, savingsCents, spendingCents: rest - savingsCents }
}

export function expectedIrregularCents(input: BudgetInput): Cents {
  return monthlyIncome(input.incomes.filter((i) => i.kind === 'irregular'))
}

export function applyWindfall(input: BudgetInput, base: BudgetResult, receivedIrregularCents: Cents, savingsSharePct: number): PeriodBudget {
  const expectedCents = expectedIrregularCents(input)
  const unpaidFixed = Math.max(0, base.fixedCents - base.incomeCents)
  const split = splitWindfall(receivedIrregularCents - expectedCents, unpaidFixed, savingsSharePct)
  const windfall: Windfall = { receivedCents: Math.max(0, receivedIrregularCents), expectedCents, ...split }
  if (split.surplusCents === 0) return { ...base, windfall }

  const stillUnpaid = unpaidFixed - split.coveredFixedCents
  const spendableCents = (base.status === 'deficit' ? 0 : base.spendableCents) + split.spendingCents
  const savingsCents = base.savingsCents + split.savingsCents
  const allocations = distribute(spendableCents, input.categories)
  let status: BudgetStatus = base.status
  let shortfallCents = base.shortfallCents
  if (stillUnpaid > 0) {
    status = 'deficit'
    shortfallCents = stillUnpaid + base.minimumsCents
  } else if (spendableCents < base.minimumsCents) {
    status = 'below_minimums'
    shortfallCents = base.minimumsCents - spendableCents
  } else if (base.status !== 'reduced_savings') {
    status = 'ok'
    shortfallCents = 0
  }
  return {
    ...base,
    status,
    shortfallCents,
    savingsCents,
    spendableCents,
    allocations,
    suggestions: status === 'ok' ? [] : base.suggestions,
    windfall,
  }
}

export function periodIncomeCents(budget: PeriodBudget): Cents {
  return budget.incomeCents + budget.windfall.surplusCents
}
