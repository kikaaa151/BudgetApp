import { sum, type Cents } from './money'
import { previousPeriods, type IsoDate, type Period } from './period'
import type { Expense } from './pacing'

export interface TrendPoint {
  period: Period
  spentCents: Cents
}

export function spendingTrend(
  expenses: readonly Pick<Expense, 'amountCents' | 'date'>[],
  payday: number,
  today: IsoDate,
  count = 6,
): TrendPoint[] {
  return previousPeriods(today, payday, count).map((period) => ({
    period,
    spentCents: sum(expenses.filter((e) => e.date >= period.start && e.date <= period.end).map((e) => e.amountCents)),
  }))
}
