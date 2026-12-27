import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { dueDatesInPeriod } from '../core/cash'
import { periodFor } from '../core/period'
import { formatters } from '../lib/format'
import { buildDemoData } from './demo'
import { IndexedDbRepository } from './indexedDbRepository'
import { normalizeData } from './normalize'
import { buildDashboard } from './selectors'
import type { AppData } from './types'

type Loose = Record<string, unknown>

function oldShape(): Loose {
  const data = structuredClone(buildDemoData('2026-12-27')) as unknown as Loose & {
    profile: Loose
    fixed_expenses: Loose[]
    goals: Loose[]
    expenses: Loose[]
  }
  delete data.profile.windfallSavingsPct
  for (const f of data.fixed_expenses) {
    delete f.dueDay
    delete f.dueMonth
  }
  for (const g of data.goals) delete g.reserveMonths
  for (const e of data.expenses) {
    delete e.accountId
    delete e.balanceAt
  }
  data.accounts = []
  data.fixed_payments = []
  data.income_receipts = []
  return data
}

describe('data saved by older app versions', () => {
  it('is filled with defaults when loaded, so the dashboard renders', async () => {
    const repo = new IndexedDbRepository('local', 'old-version')
    await repo.replaceAll(oldShape() as unknown as AppData)
    const data = await repo.load()
    expect(data.fixed_expenses.every((f) => f.dueDay === 2)).toBe(true)
    expect(data.fixed_expenses.find((f) => f.frequency === 'yearly')!.dueMonth).toBe(1)
    expect(data.profile!.windfallSavingsPct).toBe(70)
    expect(data.accounts).toEqual([])
    const d = buildDashboard(data, '2026-12-27')
    const f = formatters('sk')
    expect(() => d.recent.map((e) => f.dayMonth(e.spentOn))).not.toThrow()
    expect(d.cash).toBeNull()
  })

  it('never produces invalid due dates and formatting never throws', () => {
    const period = periodFor('2026-12-27', 2)
    const broken = { id: 'x', amountCents: 100, frequency: 'monthly' as const, dueDay: undefined as unknown as number, dueMonth: null }
    expect(dueDatesInPeriod(broken, period)).toEqual([])
    expect(dueDatesInPeriod({ ...broken, dueDay: 10, frequency: 'yearly' }, period)).toEqual([])
    expect(formatters('sk').dayMonth('2026-12-NaN')).toBe('–')
    expect(normalizeData({}).expenses).toEqual([])
  })
})
