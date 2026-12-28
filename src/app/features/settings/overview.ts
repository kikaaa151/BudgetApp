import { computeBudget, monthlyFixed, monthlyIncome } from '../../../core/budget'
import { balances, isSpendable } from '../../../data/accounts'
import { budgetInput, type Dashboard } from '../../../data/selectors'
import type { AppData } from '../../../data/types'
import { DEFAULT_SAVINGS_PCT } from '../budget/forms'

export interface SettingsOverview {
  accountCount: number
  spendableCount: number
  /** Current spendable total (bank + cash), null when no account is set up. */
  balanceCents: number | null
  /** Savings accounts, kept apart because they are not money to spend. */
  savingsBalanceCents: number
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

/** Use as `computed(() => settingsOverview(store.data(), store.dashboard()))`. */
export function settingsOverview(data: AppData, d: Dashboard): SettingsOverview {
  let budget: ReturnType<typeof computeBudget> | null = null
  try {
    budget = data.income_sources.length ? computeBudget(budgetInput(data)) : null
  } catch {
    budget = null
  }
  const all = balances(data)
  const savingsBalanceCents = data.accounts.filter((a) => !isSpendable(a)).reduce((s, a) => s + (all.get(a.id) ?? a.balanceCents), 0)
  return {
    accountCount: data.accounts.length,
    spendableCount: data.accounts.filter(isSpendable).length,
    balanceCents: d.cash ? d.cash.totalBalanceCents : data.accounts.length ? 0 : null,
    savingsBalanceCents,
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
