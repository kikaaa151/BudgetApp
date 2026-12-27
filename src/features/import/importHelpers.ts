import type { ColumnMapping, ImportCandidate, ParsedCsv } from '../../import/csv'
import type { ExpenseRow } from '../../data/types'

export const MAX_FILE_BYTES = 5 * 1024 * 1024
export type CsvEncoding = 'utf-8' | 'windows-1250'
export type FileProblem = 'empty' | 'tooLarge' | 'noRows' | 'unparseable' | 'read'

export function hasReplacementChars(text: string): boolean {
  return text.includes('\uFFFD')
}

/** Decodes as UTF-8; if that yields replacement characters, the file is most likely a Slovak bank export in windows-1250. */
export function decodeCsv(bytes: ArrayBuffer | Uint8Array): { text: string; encoding: CsvEncoding } {
  const utf8 = new TextDecoder('utf-8').decode(bytes)
  if (!hasReplacementChars(utf8)) return { text: utf8, encoding: 'utf-8' }
  return { text: new TextDecoder('windows-1250').decode(bytes), encoding: 'windows-1250' }
}

export function checkParsed(text: string, csv: ParsedCsv): FileProblem | null {
  if (!text.trim()) return 'empty'
  if (csv.headers.length < 2) return 'unparseable'
  if (csv.rows.length === 0) return 'noRows'
  return null
}

export type MappingProblem = 'sameColumn' | 'noDescription'

export function checkMapping(mapping: ColumnMapping): MappingProblem | null {
  if (mapping.date === mapping.amount) return 'sameColumn'
  const description = mapping.description.filter((i) => i !== mapping.date && i !== mapping.amount)
  if (description.length === 0) return 'noDescription'
  return null
}

export function defaultSelection(candidates: readonly ImportCandidate[]): Set<number> {
  return new Set(candidates.filter((c) => c.duplicate === 'none').map((c) => c.line))
}

export type ImportExpense = Omit<ExpenseRow, 'updatedAt'>

export function toExpenses(
  candidates: readonly ImportCandidate[],
  selected: ReadonlySet<number>,
  categoryFor: (c: ImportCandidate) => string,
  newId: () => string,
): ImportExpense[] {
  return candidates
    .filter((c) => selected.has(c.line))
    .map((c) => ({
      id: newId(),
      amountCents: c.amountCents,
      description: c.description,
      categoryId: categoryFor(c),
      spentOn: c.date,
      source: 'import',
      recurringId: null,
      importHash: c.importHash,
    }))
}
