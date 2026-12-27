import type { Allocation } from './budget'
import type { Cents } from './money'
import type { IsoDate } from './period'
import { addMonthsClamped } from './recurring'
import { goalProgress } from './simulate'
import type { CategoryConfig, DefaultCategoryKey } from './types'

export const ESSENTIAL_KEYS: readonly DefaultCategoryKey[] = ['food', 'transport', 'health']
export const RESERVE_MONTH_OPTIONS = [1, 3, 6] as const
export type ReserveMonths = (typeof RESERVE_MONTH_OPTIONS)[number]
export const DEFAULT_RESERVE_MONTHS: ReserveMonths = 3
export const IRREGULAR_RESERVE_MONTHS: ReserveMonths = 6
export const MINI_RESERVE_MONTHS = 1

export interface SavingsGoal {
  id: string
  kind: 'goal' | 'reserve'
  targetCents: Cents
  savedCents: Cents
  targetDate: IsoDate | null
}

export type GoalStatus = 'done' | 'on_track' | 'behind' | 'open'

export interface GoalAllocation {
  goalId: string
  cents: Cents
  requiredCents: Cents
  shortfallCents: Cents
  status: GoalStatus
  projectedDate: IsoDate | null
}

export interface SavingsSplit {
  allocations: GoalAllocation[]
  unassignedCents: Cents
  miniReserveCents: Cents
}

export function essentialMonthlyCents(
  fixedCents: Cents,
  allocations: readonly Allocation[],
  categories: readonly Pick<CategoryConfig, 'id' | 'key'>[],
): Cents {
  const essential = new Set(categories.filter((c) => c.key && ESSENTIAL_KEYS.includes(c.key)).map((c) => c.id))
  return fixedCents + allocations.filter((a) => essential.has(a.categoryId)).reduce((s, a) => s + a.limitCents, 0)
}

export function reserveTargetCents(essentialMonthly: Cents, months: number): Cents {
  return Math.max(0, essentialMonthly) * months
}

export function recommendedReserveMonths(hasIrregularIncome: boolean): ReserveMonths {
  return hasIrregularIncome ? IRREGULAR_RESERVE_MONTHS : DEFAULT_RESERVE_MONTHS
}

export function splitSavings(
  savingsCents: Cents,
  goals: readonly SavingsGoal[],
  today: IsoDate,
  essentialMonthly: Cents = 0,
): SavingsSplit {
  let left = Math.max(0, savingsCents)
  const given = new Map<string, Cents>(goals.map((g) => [g.id, 0]))
  const required = new Map<string, Cents>()
  const remaining = (g: SavingsGoal) => Math.max(0, g.targetCents - g.savedCents) - given.get(g.id)!
  const give = (g: SavingsGoal, cap: Cents) => {
    const cents = Math.max(0, Math.min(cap, remaining(g), left))
    given.set(g.id, given.get(g.id)! + cents)
    left -= cents
  }
  const reserves = goals.filter((g) => g.kind === 'reserve')
  const dated = goals
    .filter((g) => g.kind === 'goal' && g.targetDate)
    .sort((a, b) => a.targetDate!.localeCompare(b.targetDate!) || a.id.localeCompare(b.id))
  const undated = goals.filter((g) => g.kind === 'goal' && !g.targetDate)
  const miniReserveCents = Math.max(0, essentialMonthly) * MINI_RESERVE_MONTHS

  for (const g of reserves) give(g, Math.max(0, miniReserveCents - g.savedCents))
  for (const g of dated) {
    const need = goalProgress(g.targetCents, g.savedCents, 0, today, g.targetDate!).requiredMonthlyCents
    required.set(g.id, need)
    give(g, need)
  }
  for (const g of reserves) give(g, Infinity)
  for (const g of undated) give(g, Infinity)
  for (const g of dated) give(g, Infinity)

  const allocations = goals.map<GoalAllocation>((g) => {
    const cents = given.get(g.id)!
    const open = Math.max(0, g.targetCents - g.savedCents)
    const requiredCents = required.get(g.id) ?? 0
    const projectedDate = open === 0 ? today : cents > 0 ? addMonthsClamped(today, Math.ceil(open / cents)) : null
    let status: GoalStatus = 'open'
    if (open === 0) status = 'done'
    else if (g.targetDate) status = cents >= requiredCents ? 'on_track' : 'behind'
    return {
      goalId: g.id,
      cents,
      requiredCents,
      shortfallCents: status === 'behind' ? requiredCents - cents : 0,
      status,
      projectedDate,
    }
  })
  return { allocations, unassignedCents: left, miniReserveCents }
}
