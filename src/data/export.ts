import type { AppData } from './types'

export const EXPORT_SCHEMA_VERSION = 2
export const CSV_BOM = '\uFEFF'
export const CSV_HEADER = ['date', 'amount', 'description', 'category', 'source'] as const

export interface JsonExport {
  schemaVersion: number
  exportedAt: string
  data: AppData
}

export function toJson(data: AppData, exportedAt: string = new Date().toISOString()): string {
  const payload: JsonExport = { schemaVersion: EXPORT_SCHEMA_VERSION, exportedAt, data }
  return JSON.stringify(payload, null, 2)
}

export function centsToDecimal(cents: number): string {
  const abs = Math.abs(Math.round(cents))
  const whole = Math.floor(abs / 100)
  const fraction = String(abs % 100).padStart(2, '0')
  return `${cents < 0 ? '-' : ''}${whole},${fraction}`
}

// Text cells starting with these characters would be evaluated as formulas by spreadsheet apps.
const FORMULA_START = /^[=+\-@\t\r]/

export function csvCell(value: string, { text = false } = {}): string {
  const safe = text && FORMULA_START.test(value) ? `'${value}` : value
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

export function toCsv(data: AppData, categoryName: (categoryId: string) => string): string {
  const rows = [...data.expenses]
    .sort((a, b) => a.spentOn.localeCompare(b.spentOn) || a.id.localeCompare(b.id))
    .map((e) =>
      [
        csvCell(e.spentOn),
        csvCell(centsToDecimal(e.amountCents)),
        csvCell(e.description, { text: true }),
        csvCell(categoryName(e.categoryId), { text: true }),
        csvCell(e.source),
      ].join(';'),
    )
  return CSV_BOM + [CSV_HEADER.join(';'), ...rows].join('\r\n') + '\r\n'
}
