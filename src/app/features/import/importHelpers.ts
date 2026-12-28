import { matchFixedPayment, type DueItem, type DueRule } from '../../../core/cash'
import { diffDays } from '../../../core/period'
import type { ColumnMapping, ImportCandidate, ParsedCsv } from '../../../import/csv'
import type { ExpenseRow, FixedPaymentRow } from '../../../data/types'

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
type BalanceFields = Pick<ExpenseRow, 'accountId' | 'balanceAt'>

export function toExpenses(
  candidates: readonly ImportCandidate[],
  selected: ReadonlySet<number>,
  categoryFor: (c: ImportCandidate) => string,
  newId: () => string,
  link: (c: ImportCandidate) => BalanceFields = () => ({ accountId: null, balanceAt: null }),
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
      ...link(c),
    }))
}

/** Pairs bank rows with the unpaid fixed payments they pay; each payment is used at most once. */
export function matchFixedRows(
  candidates: readonly ImportCandidate[],
  rules: readonly (DueRule & { name: string })[],
  unpaid: readonly DueItem[],
): Map<number, DueItem> {
  const pool = unpaid.filter((i) => !i.paid)
  const matches = new Map<number, DueItem>()
  for (const c of candidates) {
    if (c.duplicate === 'imported') continue
    const item = matchFixedPayment(c, rules, pool)
    if (!item) continue
    matches.set(c.line, item)
    pool.splice(pool.indexOf(item), 1)
  }
  return matches
}

/** Rows that look like a fixed payment already marked as paid (same amount, within a week of its due or paid date). */
export function alreadyPaidFixed<P extends Pick<FixedPaymentRow, 'amountCents' | 'paidOn' | 'dueDate'>>(
  candidates: readonly ImportCandidate[],
  payments: readonly P[],
  toleranceDays = 7,
): Map<number, P> {
  const near = (a: string, b: string) => Math.abs(diffDays(a, b)) <= toleranceDays
  const found = new Map<number, P>()
  const pool = [...payments]
  for (const c of candidates) {
    if (c.duplicate !== 'none') continue
    const index = pool.findIndex((p) => p.amountCents === c.amountCents && (near(p.paidOn, c.date) || near(p.dueDate, c.date)))
    if (index < 0) continue
    found.set(c.line, pool[index]!)
    pool.splice(index, 1)
  }
  return found
}
