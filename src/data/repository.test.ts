import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { buildDemoData } from './demo'
import { IndexedDbRepository } from './indexedDbRepository'
import { materializeRecurring } from './materialize'

describe('IndexedDbRepository', () => {
  it('round-trips data and keeps spaces separate', async () => {
    const demo = new IndexedDbRepository('demo', 'demo')
    const local = new IndexedDbRepository('local', 'local')
    const data = buildDemoData('2026-12-27')
    await demo.replaceAll(data)
    const loaded = await demo.load()
    expect(loaded.profile).toEqual(data.profile)
    expect(loaded.expenses).toHaveLength(data.expenses.length)
    expect(loaded.categories.map((c) => c.id).sort()).toEqual(data.categories.map((c) => c.id).sort())
    expect((await local.load()).expenses).toHaveLength(0)
  })

  it('upserts, removes and clears only its own space', async () => {
    const local = new IndexedDbRepository('local', 'local')
    const row = buildDemoData('2026-12-27').expenses[0]!
    await local.upsert('expenses', [row])
    await local.upsert('expenses', [{ ...row, amountCents: 999 }])
    expect((await local.load()).expenses).toEqual([{ ...row, amountCents: 999 }])
    await local.remove('expenses', [row.id])
    expect((await local.load()).expenses).toHaveLength(0)
    await local.upsert('expenses', [row])
    await local.clear()
    expect((await local.load()).expenses).toHaveLength(0)
    expect((await new IndexedDbRepository('demo', 'demo').load()).expenses.length).toBeGreaterThan(0)
  })
})

describe('materializeRecurring', () => {
  const rule = {
    id: 'r1',
    updatedAt: '',
    amountCents: 1_299,
    description: 'Spotify Premium',
    categoryId: 'c',
    frequency: 'monthly' as const,
    startDate: '2026-10-15',
    endDate: null,
    occurrences: 1,
    active: true,
  }

  it('creates missing occurrences once with deterministic ids', () => {
    const first = materializeRecurring({ recurring_payments: [rule], expenses: [] }, '2026-12-27', 'now')
    expect(first.expenses.map((e) => e.spentOn)).toEqual(['2026-11-15', '2026-12-15'])
    expect(first.recurring[0]!.occurrences).toBe(3)
    const again = materializeRecurring({ recurring_payments: first.recurring, expenses: first.expenses }, '2026-12-27', 'now')
    expect(again.expenses).toHaveLength(0)
  })

  it('skips inactive rules', () => {
    expect(materializeRecurring({ recurring_payments: [{ ...rule, active: false }], expenses: [] }, '2026-12-27', 'now').expenses).toHaveLength(0)
  })
})
