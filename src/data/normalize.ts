import { DEFAULT_WINDFALL_SAVINGS_PCT } from '../core/windfall'
import { TABLES, emptyData, type AppData } from './types'

type Loose = Record<string, unknown>

const validDay = (value: unknown) => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 31
const validMonth = (value: unknown) => Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 12

export function normalizeData(raw: Partial<AppData> | Loose): AppData {
  const input = raw as Loose
  const data = emptyData()
  const profile = input.profile as Loose | null | undefined
  data.profile = profile
    ? ({
        windfallSavingsPct: DEFAULT_WINDFALL_SAVINGS_PCT,
        language: 'sk',
        ...profile,
      } as AppData['profile'])
    : null
  const payday = validDay(profile?.payday) ? (profile!.payday as number) : 1
  for (const table of TABLES) {
    const rows = input[table]
    ;(data as unknown as Record<string, unknown[]>)[table] = Array.isArray(rows) ? rows : []
  }
  data.fixed_expenses = data.fixed_expenses.map((f) => {
    const row = f as unknown as Loose
    return {
      ...f,
      dueDay: validDay(row.dueDay) ? (row.dueDay as number) : payday,
      dueMonth: f.frequency === 'yearly' ? (validMonth(row.dueMonth) ? (row.dueMonth as number) : 1) : null,
    }
  })
  data.goals = data.goals.map((g) => ({ ...g, reserveMonths: (g as unknown as Loose).reserveMonths === undefined ? null : g.reserveMonths }))
  const link = <T extends object>(r: T) => ({ ...r, accountId: (r as Loose).accountId ?? null, balanceAt: (r as Loose).balanceAt ?? null })
  data.expenses = data.expenses.map(link)
  data.income_receipts = data.income_receipts.map(link)
  data.fixed_payments = data.fixed_payments.map(link)
  return data
}
