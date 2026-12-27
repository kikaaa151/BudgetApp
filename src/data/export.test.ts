import { describe, expect, it } from 'vitest'
import { CSV_BOM, EXPORT_SCHEMA_VERSION, toCsv, toJson } from './export'
import { emptyData, type AppData, type ExpenseRow } from './types'

function expense(patch: Partial<ExpenseRow>): ExpenseRow {
  return {
    id: 'e1',
    updatedAt: '2026-12-01T10:00:00.000Z',
    amountCents: 1250,
    description: 'Tesco',
    categoryId: 'c-food',
    spentOn: '2026-12-01',
    source: 'manual',
    recurringId: null,
    importHash: null,
    accountId: null,
    balanceAt: null,
    ...patch,
  }
}

function withExpenses(...expenses: ExpenseRow[]): AppData {
  return { ...emptyData(), expenses }
}

const names: Record<string, string> = { 'c-food': 'Jedlo a potraviny', 'c-x': 'Iné; "rôzne"' }
const categoryName = (id: string) => names[id] ?? id

describe('toCsv', () => {
  it('starts with a BOM and header and uses CRLF lines', () => {
    const csv = toCsv(withExpenses(expense({})), categoryName)
    expect(csv.startsWith(CSV_BOM)).toBe(true)
    expect(csv.slice(1).split('\r\n')).toEqual([
      'date;amount;description;category;source',
      '2026-12-01;12,50;Tesco;Jedlo a potraviny;manual',
      '',
    ])
  })

  it('formats amounts with comma decimals', () => {
    const csv = toCsv(
      withExpenses(
        expense({ id: 'a', amountCents: 5 }),
        expense({ id: 'b', amountCents: 123400 }),
        expense({ id: 'c', amountCents: -990 }),
      ),
      categoryName,
    )
    const amounts = csv.slice(1).split('\r\n').slice(1, 4).map((line) => line.split(';')[1])
    expect(amounts).toEqual(['0,05', '1234,00', '-9,90'])
  })

  it('quotes cells with semicolons, quotes and newlines', () => {
    const csv = toCsv(withExpenses(expense({ description: 'Pizza "Napoli"; 2 ks\nvečer', categoryId: 'c-x' })), categoryName)
    expect(csv).toContain('2026-12-01;12,50;"Pizza ""Napoli""; 2 ks\nvečer";"Iné; ""rôzne""";manual\r\n')
  })

  it('neutralises spreadsheet formulas in text cells', () => {
    const csv = toCsv(withExpenses(expense({ description: '=HYPERLINK("x")' })), categoryName)
    expect(csv).toContain(';"\'=HYPERLINK(""x"")";')
  })

  it('sorts expenses by date', () => {
    const csv = toCsv(
      withExpenses(expense({ id: 'late', spentOn: '2026-12-20' }), expense({ id: 'early', spentOn: '2026-11-02' })),
      categoryName,
    )
    expect(csv.slice(1).split('\r\n').slice(1, 3).map((l) => l.slice(0, 10))).toEqual(['2026-11-02', '2026-12-20'])
  })
})

describe('toJson', () => {
  it('round-trips the full data with schema version and export time', () => {
    const data: AppData = {
      ...withExpenses(expense({ description: 'Káva ☕ "s mliekom"' })),
      profile: {
        payday: 15,
        savingsPct: 20,
        windfallSavingsPct: 70,
        onboardingDone: true,
        language: 'sk',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    }
    const parsed = JSON.parse(toJson(data, '2026-12-27T12:00:00.000Z'))
    expect(parsed).toEqual({ schemaVersion: EXPORT_SCHEMA_VERSION, exportedAt: '2026-12-27T12:00:00.000Z', data })
  })
})
