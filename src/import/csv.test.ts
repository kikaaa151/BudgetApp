import { describe, expect, it } from 'vitest'
import { buildCandidates, detectDateFormat, guessMapping, parseCsv, parseDate } from './csv'

const bankCsv = `\uFEFFDátum zaúčtovania;Suma;Mena;Protistrana;Poznámka
02.01.2027;-12,40;EUR;LIDL SK;Nákup
02.01.2027;-12,40;EUR;LIDL SK;Nákup
03.01.2027;1 850,00;EUR;Zamestnávateľ;Mzda
04.01.2027;-1.234,50;EUR;IKEA Bratislava;
31.02.2027;-5,00;EUR;Chyba;
05.01.2027;abc;EUR;Chyba;`

describe('csv import', () => {
  it('parses semicolon CSV with BOM and guesses the mapping', () => {
    const csv = parseCsv(bankCsv)
    expect(csv.headers).toHaveLength(5)
    const mapping = guessMapping(csv)
    expect(mapping).toMatchObject({ date: 0, amount: 1, description: [3, 4], dateFormat: 'DD.MM.YYYY' })
    expect(mapping.signMode).toBe('negative_is_expense')
  })

  it('builds candidates, skips income, reports errors and keeps identical rows distinct', () => {
    const csv = parseCsv(bankCsv)
    const { candidates, errors, skippedIncome } = buildCandidates(csv, guessMapping(csv), [])
    expect(skippedIncome).toBe(1)
    expect(errors).toEqual([
      { line: 6, reason: 'date' },
      { line: 7, reason: 'amount' },
    ])
    expect(candidates.map((c) => c.amountCents)).toEqual([1240, 1240, 123450])
    expect(candidates[0]!.importHash).not.toBe(candidates[1]!.importHash)
    expect(candidates[2]!.description).toBe('IKEA Bratislava')
  })

  it('detects already imported and possible manual duplicates', () => {
    const csv = parseCsv(bankCsv)
    const mapping = guessMapping(csv)
    const first = buildCandidates(csv, mapping, []).candidates
    const again = buildCandidates(csv, mapping, [
      { spentOn: first[0]!.date, amountCents: 1240, description: 'x', importHash: first[0]!.importHash },
      { spentOn: '2027-01-04', amountCents: 123450, description: 'nábytok', importHash: null },
    ]).candidates
    expect(again.map((c) => c.duplicate)).toEqual(['imported', 'none', 'possible'])
  })

  it('parses comma CSV with ISO dates and positive amounts', () => {
    const csv = parseCsv('date,amount,description\n2027-01-05,"12.50",Coffee\n2027-01-06,3,Bus')
    const mapping = guessMapping(csv)
    expect(mapping.signMode).toBe('all_expenses')
    expect(buildCandidates(csv, mapping, []).candidates).toHaveLength(2)
  })

  it('validates dates strictly', () => {
    expect(parseDate('29.02.2028', 'DD.MM.YYYY')).toBe('2028-02-29')
    expect(parseDate('29.02.2027', 'DD.MM.YYYY')).toBeNull()
    expect(parseDate('12/31/2026', 'MM/DD/YYYY')).toBe('2026-12-31')
    expect(detectDateFormat(['31/12/2026', '01/01/2027'])).toBe('DD/MM/YYYY')
  })
})
