import { describe, expect, it } from 'vitest'
import { buildCandidates, parseCsv, type ColumnMapping } from '../../../import/csv'
import { alreadyPaidFixed, checkMapping, checkParsed, decodeCsv, defaultSelection, matchFixedRows, toExpenses } from './importHelpers'

describe('decodeCsv', () => {
  it('keeps valid UTF-8', () => {
    const bytes = new TextEncoder().encode('Popis\nPotraviny Žilina')
    expect(decodeCsv(bytes)).toEqual({ text: 'Popis\nPotraviny Žilina', encoding: 'utf-8' })
  })

  it('falls back to windows-1250 when UTF-8 produces replacement characters', () => {
    // "Žilina čerpacia" in windows-1250: Ž = 0x8E, č = 0xE8
    const bytes = new Uint8Array([0x8e, ...[...'ilina '].map((c) => c.charCodeAt(0)), 0xe8, ...[...'erpacia'].map((c) => c.charCodeAt(0))])
    expect(decodeCsv(bytes)).toEqual({ text: 'Žilina čerpacia', encoding: 'windows-1250' })
  })
})

describe('checkParsed', () => {
  it('detects empty, single-column and header-only files', () => {
    expect(checkParsed('  \n', parseCsv('  \n'))).toBe('empty')
    expect(checkParsed('hello world', parseCsv('hello world'))).toBe('unparseable')
    expect(checkParsed('Dátum;Suma;Popis', parseCsv('Dátum;Suma;Popis'))).toBe('noRows')
    expect(checkParsed('Dátum;Suma\n1.12.2026;-5', parseCsv('Dátum;Suma\n1.12.2026;-5'))).toBeNull()
  })
})

describe('checkMapping', () => {
  const mapping: ColumnMapping = { date: 0, amount: 1, description: [2], dateFormat: 'DD.MM.YYYY', signMode: 'negative_is_expense' }
  it('rejects overlapping columns', () => {
    expect(checkMapping({ ...mapping, description: [2] })).toBeNull()
    expect(checkMapping({ ...mapping, amount: 0 })).toBe('sameColumn')
    expect(checkMapping({ ...mapping, description: [1] })).toBe('noDescription')
  })
})

describe('selection and rows', () => {
  const csv = parseCsv('Dátum;Suma;Popis\n01.12.2026;-12,40;Lidl\n02.12.2026;-5,00;Bolt\n03.12.2026;-8,00;Kino')
  const mapping: ColumnMapping = { date: 0, amount: 1, description: [2], dateFormat: 'DD.MM.YYYY', signMode: 'negative_is_expense' }
  const first = buildCandidates(csv, mapping, [])
  const existing = [
    { spentOn: '2026-12-01', amountCents: 1240, description: 'Lidl', importHash: first.candidates[0]!.importHash },
    { spentOn: '2026-12-02', amountCents: 500, description: 'Bolt taxi', importHash: null },
  ]
  const { candidates } = buildCandidates(csv, mapping, existing)

  it('preselects only rows that are not duplicates', () => {
    expect(candidates.map((c) => c.duplicate)).toEqual(['imported', 'possible', 'none'])
    expect([...defaultSelection(candidates)]).toEqual([4])
  })

  it('builds import expenses with hash, chosen category and balance link', () => {
    let n = 0
    const rows = toExpenses(candidates, new Set([4]), () => 'entertainment', () => `id-${++n}`, (c) => ({ accountId: 'bank', balanceAt: c.date }))
    expect(rows).toEqual([
      {
        id: 'id-1',
        amountCents: 800,
        description: 'Kino',
        categoryId: 'entertainment',
        spentOn: '2026-12-03',
        source: 'import',
        recurringId: null,
        importHash: candidates[2]!.importHash,
        accountId: 'bank',
        balanceAt: '2026-12-03',
      },
    ])
  })
})

describe('fixed payments in a statement', () => {
  const csv = parseCsv('Dátum;Suma;Popis\n01.12.2026;-650,00;Prevod nájom december\n03.12.2026;-650,00;Prevod nájom\n04.12.2026;-12,00;Lidl')
  const mapping: ColumnMapping = { date: 0, amount: 1, description: [2], dateFormat: 'DD.MM.YYYY', signMode: 'negative_is_expense' }
  const { candidates } = buildCandidates(csv, mapping, [])
  const rules = [{ id: 'rent', name: 'Nájom', amountCents: 65_000, frequency: 'monthly' as const, dueDay: 2, dueMonth: null }]
  const item = { fixedId: 'rent', dueDate: '2026-12-02', amountCents: 65_000, paid: false, overdue: true }

  it('pairs only one row with an unpaid payment', () => {
    const matches = matchFixedRows(candidates, rules, [item])
    expect([...matches.keys()]).toEqual([2])
    expect(matches.get(2)).toBe(item)
  })

  it('flags rows that look like a payment already marked as paid', () => {
    const paid = alreadyPaidFixed(candidates, [{ fixedId: 'rent', amountCents: 65_000, dueDate: '2026-12-02', paidOn: '2026-12-05' }])
    expect([...paid.keys()]).toEqual([2])
    expect(alreadyPaidFixed(candidates, [{ fixedId: 'rent', amountCents: 65_000, dueDate: '2026-11-02', paidOn: '2026-11-02' }]).size).toBe(0)
  })
})
