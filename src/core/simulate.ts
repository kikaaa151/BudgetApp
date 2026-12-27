import { computeBudget, type BudgetResult } from './budget'
import { type Cents } from './money'
import { monthsBetween, type IsoDate } from './period'
import type { BudgetInput } from './types'

export interface WhatIf {
  savingsPct?: number
  incomeDeltaCents?: Cents
}

export interface SimulationResult {
  base: BudgetResult
  scenario: BudgetResult
  savingsDiffCents: Cents
  spendableDiffCents: Cents
}

export function simulate(input: BudgetInput, change: WhatIf): SimulationResult {
  const base = computeBudget(input)
  const incomes = [...input.incomes]
  if (change.incomeDeltaCents) {
    const delta = change.incomeDeltaCents
    if (delta > 0) {
      incomes.push({ id: '__sim', name: '', amountCents: delta, frequency: 'monthly', kind: 'regular' })
    } else {
      let toRemove = -delta
      for (let i = incomes.length - 1; i >= 0 && toRemove > 0; i--) {
        const inc = incomes[i]!
        const monthly = inc.frequency === 'yearly' ? Math.floor(inc.amountCents / 12) : inc.amountCents
        const cut = Math.min(monthly, toRemove)
        incomes[i] = { ...inc, frequency: 'monthly', amountCents: monthly - cut }
        toRemove -= cut
      }
    }
  }
  const scenario = computeBudget({ ...input, incomes, savingsPct: change.savingsPct ?? input.savingsPct })
  return {
    base,
    scenario,
    savingsDiffCents: scenario.savingsCents - base.savingsCents,
    spendableDiffCents: scenario.spendableCents - base.spendableCents,
  }
}

export interface GoalProgress {
  remainingCents: Cents
  progressPct: number
  monthsLeft: number
  requiredMonthlyCents: Cents
  onTrack: boolean
  projectedMonths: number | null
}

export function goalProgress(
  targetCents: Cents,
  savedCents: Cents,
  monthlySavingsCents: Cents,
  today: IsoDate,
  targetDate?: IsoDate,
): GoalProgress {
  const remainingCents = Math.max(0, targetCents - savedCents)
  const progressPct = targetCents > 0 ? Math.min(100, Math.floor((savedCents * 100) / targetCents)) : 100
  const monthsLeft = targetDate ? monthsBetween(today, targetDate) : 0
  const requiredMonthlyCents =
    remainingCents === 0 ? 0 : monthsLeft > 0 ? Math.ceil(remainingCents / monthsLeft) : remainingCents
  const projectedMonths =
    remainingCents === 0 ? 0 : monthlySavingsCents > 0 ? Math.ceil(remainingCents / monthlySavingsCents) : null
  const onTrack = remainingCents === 0 || (targetDate ? monthlySavingsCents >= requiredMonthlyCents : true)
  return { remainingCents, progressPct, monthsLeft, requiredMonthlyCents, onTrack, projectedMonths }
}
