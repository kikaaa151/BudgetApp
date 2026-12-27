import { dueOccurrences } from '../core/recurring'
import type { IsoDate } from '../core/period'
import type { AppData, ExpenseRow, RecurringRow } from './types'

export function materializeRecurring(
  data: Pick<AppData, 'recurring_payments' | 'expenses'>,
  today: IsoDate,
  stamp: string,
): { expenses: ExpenseRow[]; recurring: RecurringRow[] } {
  const existing = new Set(data.expenses.map((e) => e.id))
  const expenses: ExpenseRow[] = []
  const recurring: RecurringRow[] = []
  for (const rule of data.recurring_payments) {
    if (!rule.active) continue
    const dates = dueOccurrences(rule, today)
    if (!dates.length) continue
    for (const date of dates) {
      const id = `${rule.id}:${date}`
      if (existing.has(id)) continue
      expenses.push({
        id,
        updatedAt: stamp,
        amountCents: rule.amountCents,
        description: rule.description,
        categoryId: rule.categoryId,
        spentOn: date,
        source: 'recurring',
        recurringId: rule.id,
        importHash: null,
      })
    }
    recurring.push({ ...rule, occurrences: rule.occurrences + dates.length, updatedAt: stamp })
  }
  return { expenses, recurring }
}
