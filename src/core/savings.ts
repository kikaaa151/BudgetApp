import type { Cents } from './money'
import type { IsoDate } from './period'
import { goalProgress } from './simulate'

export interface SavingsGoal {
  id: string
  kind: 'goal' | 'reserve'
  targetCents: Cents
  savedCents: Cents
  targetDate: IsoDate | null
}

export interface SavingsSplit {
  allocations: { goalId: string; cents: Cents; requiredCents: Cents }[]
  unassignedCents: Cents
}

export function splitSavings(savingsCents: Cents, goals: readonly SavingsGoal[], today: IsoDate): SavingsSplit {
  let left = Math.max(0, savingsCents)
  const given = new Map<string, Cents>(goals.map((g) => [g.id, 0]))
  const required = new Map<string, Cents>()
  const remaining = (g: SavingsGoal) => Math.max(0, g.targetCents - g.savedCents) - given.get(g.id)!
  const give = (g: SavingsGoal, cap: Cents) => {
    const cents = Math.max(0, Math.min(cap, remaining(g), left))
    given.set(g.id, given.get(g.id)! + cents)
    left -= cents
  }

  const dated = goals
    .filter((g) => g.kind === 'goal' && g.targetDate)
    .sort((a, b) => a.targetDate!.localeCompare(b.targetDate!) || a.id.localeCompare(b.id))
  for (const g of dated) {
    const need = goalProgress(g.targetCents, g.savedCents, 0, today, g.targetDate!).requiredMonthlyCents
    required.set(g.id, need)
    give(g, need)
  }
  for (const g of goals.filter((g) => g.kind === 'reserve')) give(g, Infinity)
  for (const g of goals.filter((g) => g.kind === 'goal')) give(g, Infinity)

  return {
    allocations: goals.map((g) => ({ goalId: g.id, cents: given.get(g.id)!, requiredCents: required.get(g.id) ?? 0 })),
    unassignedCents: left,
  }
}
