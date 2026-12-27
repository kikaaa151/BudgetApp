import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { parseBackup } from './backup'
import { buildDemoData } from './demo'
import { toJson } from './export'
import { IndexedDbRepository } from './indexedDbRepository'
import type { AppData } from './types'

const demo = buildDemoData('2026-12-27')
const json = (patch: (d: AppData) => void, version = 1) => {
  const data = structuredClone(demo)
  patch(data)
  return JSON.stringify({ schemaVersion: version, exportedAt: '2026-12-27T10:00:00.000Z', data })
}

describe('backup export → import', () => {
  it('restores exactly what was exported, with record counts for the preview', async () => {
    const result = parseBackup(toJson(demo, '2026-12-27T10:00:00.000Z'))
    if (!result.ok) throw new Error(result.error)
    expect(result.backup.data).toEqual(demo)
    expect(result.backup.exportedAt).toBe('2026-12-27T10:00:00.000Z')
    expect(result.backup.counts.expenses).toBe(demo.expenses.length)
    expect(result.backup.counts.categories).toBe(7)

    const repo = new IndexedDbRepository('local', 'backup-roundtrip')
    await repo.replaceAll(result.backup.data)
    const loaded = await repo.load()
    expect(loaded.profile).toEqual(demo.profile)
    for (const table of ['expenses', 'categories', 'goals', 'income_sources', 'fixed_expenses'] as const) {
      expect([...loaded[table]].sort((a, b) => a.id.localeCompare(b.id))).toEqual([...demo[table]].sort((a, b) => a.id.localeCompare(b.id)))
    }
  })

  it('migrates a version 1 backup and fills the new fields with defaults', () => {
    const v1 = structuredClone(demo) as unknown as Record<string, unknown> & { profile: Record<string, unknown>; goals: Record<string, unknown>[] }
    delete v1.profile.windfallSavingsPct
    for (const g of v1.goals) delete g.reserveMonths
    delete v1.income_receipts
    const result = parseBackup(JSON.stringify({ schemaVersion: 1, exportedAt: '2026-12-01T10:00:00.000Z', data: v1 }))
    if (!result.ok) throw new Error(result.error)
    expect(result.backup.data.profile!.windfallSavingsPct).toBe(70)
    expect(result.backup.data.goals.every((g) => g.reserveMonths === null)).toBe(true)
    expect(result.backup.data.income_receipts).toEqual([])
  })

  it.each([
    ['not JSON', '{ broken', 'json'],
    ['unknown schema version', json(() => {}, 3), 'version'],
    ['missing schema version', JSON.stringify({ data: demo }), 'version'],
    ['negative amount', json((d) => (d.expenses[0]!.amountCents = -5)), 'schema'],
    ['fractional cents', json((d) => (d.income_sources[0]!.amountCents = 10.5)), 'schema'],
    ['savings over 80 %', json((d) => (d.profile!.savingsPct = 95)), 'schema'],
    ['missing table', json((d) => delete (d as Partial<AppData>).goals), 'schema'],
    ['expense with unknown category', json((d) => (d.expenses[0]!.categoryId = 'nope')), 'references'],
    ['duplicate ids', json((d) => d.expenses.push(d.expenses[0]!)), 'duplicates'],
  ])('rejects %s', (_, text, error) => {
    const result = parseBackup(text)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toBe(error)
  })
})

describe('replaceAll is atomic', () => {
  it('keeps the original data when writing the new data fails midway', async () => {
    const repo = new IndexedDbRepository('local', 'atomic')
    await repo.replaceAll(demo)
    const broken = structuredClone(demo)
    ;(broken.expenses[3] as unknown as { bad: () => void }).bad = () => {}
    broken.categories = broken.categories.slice(0, 2)
    await expect(repo.replaceAll(broken)).rejects.toThrow()
    const loaded = await repo.load()
    expect(loaded.expenses).toHaveLength(demo.expenses.length)
    expect(loaded.categories).toHaveLength(7)
    expect(loaded.profile).toEqual(demo.profile)
  })
})
