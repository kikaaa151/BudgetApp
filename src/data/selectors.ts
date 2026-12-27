import { computeBudget, type BudgetResult } from '../core/budget'
import { computePace, sortByUsage, type CategoryPace, type PaceResult } from '../core/pacing'
import { periodFor, type IsoDate, type Period } from '../core/period'
import { splitSavings, type SavingsSplit } from '../core/savings'
import { spendingTrend, type TrendPoint } from '../core/trend'
import type { BudgetInput, Priority } from '../core/types'
import type { AppData, ExpenseRow } from './types'

export interface Dashboard {
  input: BudgetInput
  budget: BudgetResult
  period: Period
  pace: PaceResult
  categoriesByUsage: CategoryPace[]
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

export function buildDashboard(data: AppData, today: IsoDate): Dashboard {
  const payday = data.profile?.payday ?? 1
  const input = budgetInput(data)
  const budget = computeBudget(input)
  const period = periodFor(today, payday)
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
  return {
    input,
    budget,
    period,
    pace,
    categoriesByUsage: sortByUsage(pace.categories),
    savings: splitSavings(budget.savingsCents, data.goals, today),
    trend,
    trendAverageCents,
    recent,
  }
}
