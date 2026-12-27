import { useMemo } from 'react'
import { computeBudget, monthlyFixed, monthlyIncome } from '../../core/budget'
import { budgetInput } from '../../data/selectors'
import { useDashboard, useData } from '../../data/store'
import { DEFAULT_SAVINGS_PCT } from '../budget/forms'

export interface SettingsOverview {
  accountCount: number
  /** Current total over all accounts, null when no account is set up. */
  balanceCents: number | null
  incomeCents: number
  hasIncome: boolean
  hasIrregular: boolean
  fixedCents: number
  fixedCount: number
  unpaidCount: number
  savingsPct: number
  savingsCents: number | null
  spendableCents: number | null
  goalCount: number
  goalSavedCents: number
  goalTargetCents: number
  categoryCount: number
  recurringCount: number
}

export function useSettingsOverview(): SettingsOverview {
  const { data } = useData()
  const d = useDashboard()
  const budget = useMemo(() => {
    try {
      return data.income_sources.length ? computeBudget(budgetInput(data)) : null
    } catch {
      return null
    }
  }, [data])
  return {
    accountCount: data.accounts.length,
    balanceCents: d.cash ? d.cash.totalBalanceCents : null,
    incomeCents: monthlyIncome(data.income_sources),
    hasIncome: data.income_sources.length > 0,
    hasIrregular: data.income_sources.some((s) => s.kind === 'irregular'),
    fixedCents: monthlyFixed(data.fixed_expenses),
    fixedCount: data.fixed_expenses.length,
    unpaidCount: d.cash ? d.cash.items.filter((i) => !i.paid).length : 0,
    savingsPct: data.profile?.savingsPct ?? DEFAULT_SAVINGS_PCT,
    savingsCents: budget ? budget.savingsCents : null,
    spendableCents: budget ? budget.spendableCents : null,
    goalCount: d.goals.length,
    goalSavedCents: d.goals.reduce((s, g) => s + g.savedCents, 0),
    goalTargetCents: d.goals.reduce((s, g) => s + g.targetCents, 0),
    categoryCount: data.categories.length,
    recurringCount: data.recurring_payments.length,
  }
}
