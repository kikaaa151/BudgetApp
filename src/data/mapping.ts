import type { SyncTable } from './outbox'
import { TABLES, emptyData, type AppData, type Profile, type TableName, type Tables } from './types'

type DbRow = Record<string, unknown>

/** Columns the client keeps as ISO strings and compares as text, so they must always look like `toISOString()`. */
const TIMESTAMPS = new Set(['updatedAt', 'createdAt', 'asOf', 'balanceAt'])
/** Tables whose `created_at` is part of the client row. */
const KEEPS_CREATED_AT = new Set<SyncTable>(['profiles', 'accounts'])

/** Primary key used as the upsert conflict target. */
export const CONFLICT_TARGET: Record<SyncTable, string> = {
  profiles: 'user_id',
  fixed_payments: 'user_id,id',
  period_closures: 'user_id,id',
  accounts: 'id',
  income_sources: 'id',
  income_receipts: 'id',
  fixed_expenses: 'id',
  categories: 'id',
  goals: 'id',
  expenses: 'id',
  recurring_payments: 'id',
  classifier_corrections: 'id',
}

export const toSnake = (key: string): string => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)
export const toCamel = (key: string): string => key.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase())

function normalizeStamp(value: unknown): unknown {
  if (typeof value !== 'string') return value
  const time = Date.parse(value)
  return Number.isNaN(time) ? value : new Date(time).toISOString()
}

/** Client row → database row (snake_case, without user_id; created_at only where the client owns it). */
export function toDb(table: SyncTable, row: object): DbRow {
  const out: DbRow = {}
  for (const [key, value] of Object.entries(row)) {
    if (value === undefined) continue
    if (key === 'createdAt' && !KEEPS_CREATED_AT.has(table)) continue
    if (key === 'userId') continue
    out[toSnake(key)] = value
  }
  if (table === 'categories' && !('key' in out)) out.key = null
  return out
}

/** Database row → client row (camelCase, without user_id, timestamps normalized). */
export function fromDb<K extends TableName>(table: K, record: DbRow): Tables[K]
export function fromDb(table: 'profiles', record: DbRow): Profile
export function fromDb(table: SyncTable, record: DbRow): unknown {
  const out: Record<string, unknown> = {}
  for (const [column, value] of Object.entries(record)) {
    if (column === 'user_id') continue
    if (column === 'created_at' && !KEEPS_CREATED_AT.has(table)) continue
    const key = toCamel(column)
    if (table === 'categories' && key === 'key' && value === null) continue
    out[key] = TIMESTAMPS.has(key) ? normalizeStamp(value) : value
  }
  return out
}

/** Payload for the `replace_my_data` RPC. */
export function toReplacePayload(data: AppData): DbRow {
  const payload: DbRow = { profile: data.profile ? toDb('profiles', data.profile) : null }
  for (const table of TABLES) payload[table] = (data[table] as object[]).map((row) => toDb(table, row))
  return payload
}

/** Builds AppData from pulled database rows. */
export function fromDbData(profile: DbRow | null, tables: Partial<Record<TableName, DbRow[]>>): AppData {
  const data = emptyData()
  data.profile = profile ? fromDb('profiles', profile) : null
  for (const table of TABLES) {
    ;(data[table] as Tables[typeof table][]) = (tables[table] ?? []).map((r) => fromDb(table, r))
  }
  return data
}
