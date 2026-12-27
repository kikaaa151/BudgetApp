import { computeBudget } from '../core/budget'
import { computePace, sortByUsage, type CategoryPace, type PaceResult } from '../core/pacing'
import { periodFor, type IsoDate, type Period } from '../core/period'
import {
  essentialMonthlyCents,
  recommendedReserveMonths,
  reserveTargetCents,
  splitSavings,
  type SavingsSplit,
} from '../core/savings'
import { spendingTrend, type TrendPoint } from '../core/trend'
import type { BudgetInput, Priority } from '../core/types'
import { applyWindfall, DEFAULT_WINDFALL_SAVINGS_PCT, type PeriodBudget } from '../core/windfall'
import type { AppData, ExpenseRow, GoalRow } from './types'

export interface Dashboard {
  input: BudgetInput
  budget: PeriodBudget
  period: Period
  pace: PaceResult
  categoriesByUsage: CategoryPace[]
  essentialMonthlyCents: number
  recommendedReserveMonths: number
  goals: GoalRow[]
  savings: SavingsSplit
  trend: TrendPoint[]
  trendAverageCents: number
  recent: ExpenseRow[]
}

export function budgetInput(data: AppData): BudgetInput {
  return {
    incomes: data.income_sources,
    fixed: data.fixed_expenses,
    savingsPct: data.profile?.savingsPct ?? 0,
    categories: data.categories,
  }
}

export function receivedIrregularCents(data: AppData, period: Period): number {
  const irregular = new Set(data.income_sources.filter((s) => s.kind === 'irregular').map((s) => s.id))
  return data.income_receipts
    .filter((r) => irregular.has(r.sourceId) && r.receivedOn >= period.start && r.receivedOn <= period.end)
    .reduce((s, r) => s + r.amountCents, 0)
}

export function effectiveGoals(goals: readonly GoalRow[], essentialMonthly: number): GoalRow[] {
  return goals.map((g) =>
    g.kind === 'reserve' && g.reserveMonths ? { ...g, targetCents: reserveTargetCents(essentialMonthly, g.reserveMonths) } : g,
  )
}

export function buildDashboard(data: AppData, today: IsoDate): Dashboard {
  const payday = data.profile?.payday ?? 1
  const input = budgetInput(data)
  const base = computeBudget(input)
  const period = periodFor(today, payday)
  const budget = applyWindfall(
    input,
    base,
    receivedIrregularCents(data, period),
    data.profile?.windfallSavingsPct ?? DEFAULT_WINDFALL_SAVINGS_PCT,
  )
  const priorities = new Map<string, Priority>(data.categories.map((c) => [c.id, c.priority]))
  const expenses = data.expenses.map((e) => ({ categoryId: e.categoryId, amountCents: e.amountCents, date: e.spentOn }))
  const pace = computePace(budget.allocations, priorities, expenses, period, today)
  const trend = spendingTrend(expenses, payday, today, 6)
  const complete = trend.slice(0, -1).filter((p) => p.spentCents > 0)
  const trendAverageCents = complete.length
    ? Math.round(complete.reduce((a, p) => a + p.spentCents, 0) / complete.length)
    : 0
  const recent = [...data.expenses]
    .sort((a, b) => b.spentOn.localeCompare(a.spentOn) || b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id))
    .slice(0, 5)
  const essential = essentialMonthlyCents(base.fixedCents, base.allocations, data.categories)
  const goals = effectiveGoals(data.goals, essential)
  return {
    input,
    budget,
    period,
    pace,
    categoriesByUsage: sortByUsage(pace.categories),
    essentialMonthlyCents: essential,
    recommendedReserveMonths: recommendedReserveMonths(data.income_sources.some((s) => s.kind === 'irregular')),
    goals,
    savings: splitSavings(budget.savingsCents, goals, today, essential),
    trend,
    trendAverageCents,
    recent,
  }
}
