import Papa from 'papaparse'
import { parseAmount, type Cents } from '../core/money'
import type { IsoDate } from '../core/period'

export type DateFormat = 'YYYY-MM-DD' | 'DD.MM.YYYY' | 'DD/MM/YYYY' | 'MM/DD/YYYY'
export type SignMode = 'negative_is_expense' | 'all_expenses'

export interface ColumnMapping {
  date: number
  amount: number
  description: number[]
  dateFormat: DateFormat
  signMode: SignMode
}

export interface ParsedCsv {
  headers: string[]
  rows: string[][]
}

export interface ImportCandidate {
  line: number
  date: IsoDate
  amountCents: Cents
  description: string
  importHash: string
  duplicate: 'none' | 'imported' | 'possible'
}

export interface ImportRowError {
  line: number
  reason: 'date' | 'amount' | 'description'
}

export interface ExistingExpense {
  spentOn: IsoDate
  amountCents: Cents
  description: string
  importHash: string | null
}

export function parseCsv(text: string): ParsedCsv {
  const result = Papa.parse<string[]>(text.replace(/^\uFEFF/, '').trim(), { skipEmptyLines: 'greedy' })
  const [headers = [], ...rows] = result.data
  return { headers: headers.map((h) => h.trim()), rows: rows.map((r) => r.map((c) => c.trim())) }
}

const DATE_PATTERNS: Record<DateFormat, RegExp> = {
  'YYYY-MM-DD': /^(\d{4})-(\d{1,2})-(\d{1,2})/,
  'DD.MM.YYYY': /^(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})/,
  'DD/MM/YYYY': /^(\d{1,2})\/(\d{1,2})\/(\d{4})/,
  'MM/DD/YYYY': /^(\d{1,2})\/(\d{1,2})\/(\d{4})/,
}

export function parseDate(value: string, format: DateFormat): IsoDate | null {
  const m = value.trim().match(DATE_PATTERNS[format])
  if (!m) return null
  const [a, b, c] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const [y, mo, d] = format === 'YYYY-MM-DD' ? [a, b, c] : format === 'MM/DD/YYYY' ? [c, a, b] : [c, b, a]
  const date = new Date(Date.UTC(y, mo - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null
  return date.toISOString().slice(0, 10)
}

export function detectDateFormat(values: readonly string[]): DateFormat {
  const formats = Object.keys(DATE_PATTERNS) as DateFormat[]
  let best: DateFormat = 'DD.MM.YYYY'
  let bestScore = 0
  for (const f of formats) {
    const score = values.filter((v) => parseDate(v, f) !== null).length
    if (score > bestScore) {
      best = f
      bestScore = score
    }
  }
  return best
}

const HEADER_HINTS = {
  date: /d[aá]tum|date|zaúčtovan|zauctovan/i,
  amount: /suma|amount|čiastka|ciastka|hodnota|value|obrat/i,
  description: /popis|description|pozn[aá]mka|protistrana|obchodn|merchant|detail|správa|sprava|n[aá]zov|note/i,
}

export function guessMapping(csv: ParsedCsv): ColumnMapping {
  const columns = csv.headers.map((_, i) => i)
  const sample = csv.rows.slice(0, 20)
  const find = (re: RegExp) => csv.headers.findIndex((h) => re.test(h))
  let date = find(HEADER_HINTS.date)
  if (date < 0) date = columns.find((i) => sample.some((r) => /\d{1,4}[./-]\d{1,2}[./-]\d{1,4}/.test(r[i] ?? ''))) ?? 0
  let amount = find(HEADER_HINTS.amount)
  if (amount < 0) {
    amount = columns.find((i) => i !== date && sample.every((r) => parseAmount(r[i] ?? '') !== null)) ?? Math.min(1, columns.length - 1)
  }
  const hinted = columns.filter((i) => i !== date && i !== amount && HEADER_HINTS.description.test(csv.headers[i]!))
  const description = hinted.length ? hinted : columns.filter((i) => i !== date && i !== amount).slice(0, 1)
  const amounts = sample.map((r) => parseAmount(r[amount] ?? '') ?? 0)
  return {
    date,
    amount,
    description,
    dateFormat: detectDateFormat(sample.map((r) => r[date] ?? '')),
    signMode: amounts.some((a) => a < 0) ? 'negative_is_expense' : 'all_expenses',
  }
}

export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function hashString(input: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')
}

export function buildCandidates(
  csv: ParsedCsv,
  mapping: ColumnMapping,
  existing: readonly ExistingExpense[],
): { candidates: ImportCandidate[]; errors: ImportRowError[]; skippedIncome: number } {
  const imported = new Set(existing.map((e) => e.importHash).filter(Boolean))
  const manual = new Set(existing.filter((e) => !e.importHash).map((e) => `${e.spentOn}|${e.amountCents}`))
  const seen = new Map<string, number>()
  const candidates: ImportCandidate[] = []
  const errors: ImportRowError[] = []
  let skippedIncome = 0

  csv.rows.forEach((row, index) => {
    const line = index + 2
    const date = parseDate(row[mapping.date] ?? '', mapping.dateFormat)
    if (!date) return void errors.push({ line, reason: 'date' })
    const raw = parseAmount(row[mapping.amount] ?? '')
    if (raw === null || raw === 0) return void errors.push({ line, reason: 'amount' })
    if (mapping.signMode === 'negative_is_expense' && raw > 0) return void skippedIncome++
    const description = mapping.description
      .map((i) => row[i] ?? '')
      .filter(Boolean)
      .join(' · ')
      .slice(0, 200)
    if (!description) return void errors.push({ line, reason: 'description' })
    const amountCents = Math.abs(raw)
    const key = `${date}|${amountCents}|${normalizeText(description)}`
    const occurrence = seen.get(key) ?? 0
    seen.set(key, occurrence + 1)
    const importHash = hashString(`${key}|${occurrence}`)
    const duplicate = imported.has(importHash) ? 'imported' : manual.has(`${date}|${amountCents}`) ? 'possible' : 'none'
    candidates.push({ line, date, amountCents, description, importHash, duplicate })
  })
  return { candidates, errors, skippedIncome }
}
