import { describe, expect, it } from 'vitest'
import { buildCandidates, parseCsv, type ColumnMapping } from '../../import/csv'
import { checkMapping, checkParsed, decodeCsv, defaultSelection, toExpenses } from './importHelpers'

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

  it('builds import expenses with hash and chosen category', () => {
    let n = 0
    const rows = toExpenses(candidates, new Set([4]), () => 'entertainment', () => `id-${++n}`)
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
      },
    ])
  })
})
