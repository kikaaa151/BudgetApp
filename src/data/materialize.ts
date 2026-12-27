import { dueOccurrences } from '../core/recurring'
import type { IsoDate } from '../core/period'
import { balanceLink } from './accounts'
import { deterministicId } from '../lib/id'
import type { AppData, ExpenseRow, RecurringRow } from './types'

export function materializeRecurring(
  data: Pick<AppData, 'recurring_payments' | 'expenses'> & Partial<Pick<AppData, 'accounts'>>,
  today: IsoDate,
  stamp: string,
): { expenses: ExpenseRow[]; recurring: RecurringRow[] } {
  const existing = new Set(data.expenses.map((e) => e.id))
  const accounts = data.accounts ?? []
  const expenses: ExpenseRow[] = []
  const recurring: RecurringRow[] = []
  for (const rule of data.recurring_payments) {
    if (!rule.active) continue
    const dates = dueOccurrences(rule, today)
    if (!dates.length) continue
    for (const date of dates) {
      const id = deterministicId(`${rule.id}:${date}`)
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
        ...balanceLink(accounts, date, stamp, { mode: 'statement' }),
      })
    }
    recurring.push({ ...rule, occurrences: rule.occurrences + dates.length, updatedAt: stamp })
  }
  return { expenses, recurring }
}
