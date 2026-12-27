import type { TableName } from './types'

export type SyncTable = TableName | 'profiles'

export interface OutboxOp {
  seq?: number
  space: string
  table: SyncTable
  op: 'upsert' | 'delete'
  id: string
  row?: unknown
}

export interface PushStep {
  table: SyncTable
  op: 'upsert' | 'delete'
  /** Latest row per id for upserts, ids for deletes. */
  items: { id: string; row?: unknown }[]
  /** Outbox entries that are done once this step succeeds. */
  seqs: number[]
}

/** Parents before children, so foreign keys exist when a row that references them arrives. */
export const PUSH_ORDER: readonly SyncTable[] = [
  'profiles',
  'accounts',
  'categories',
  'income_sources',
  'fixed_expenses',
  'goals',
  'recurring_payments',
  'expenses',
  'income_receipts',
  'fixed_payments',
  'classifier_corrections',
  'period_closures',
]

/** Nothing references these tables, so deleting their rows first never breaks a foreign key and frees unique keys (e.g. import_hash). */
const LEAF_TABLES = new Set<SyncTable>(['expenses', 'income_receipts', 'fixed_payments', 'classifier_corrections', 'period_closures'])

const MAX_BATCH = 500

/**
 * Turns the outbox into push steps:
 * - several operations for the same row collapse into the last one (an upsert carries the newest row),
 * - leaf deletes go first, then upserts parent → child, then the remaining deletes child → parent,
 * - within a table the original order of the rows is kept.
 */
export function planPush(ops: readonly OutboxOp[]): PushStep[] {
  const latest = new Map<string, { first: number; op: OutboxOp; seqs: number[] }>()
  ops.forEach((op, index) => {
    const key = `${op.table}:${op.id}`
    const entry = latest.get(key)
    if (entry) {
      entry.op = op
      if (op.seq !== undefined) entry.seqs.push(op.seq)
    } else {
      latest.set(key, { first: index, op, seqs: op.seq === undefined ? [] : [op.seq] })
    }
  })
  const entries = [...latest.values()].sort((a, b) => a.first - b.first)
  const phase = ({ op }: { op: OutboxOp }) => (op.op === 'upsert' ? 1 : LEAF_TABLES.has(op.table) ? 0 : 2)

  const steps: PushStep[] = []
  for (const p of [0, 1, 2]) {
    const tables = [...PUSH_ORDER]
    if (p === 2) tables.reverse()
    for (const table of tables) {
      const group = entries.filter((e) => phase(e) === p && e.op.table === table)
      for (let i = 0; i < group.length; i += MAX_BATCH) {
        const chunk = group.slice(i, i + MAX_BATCH)
        steps.push({
          table,
          op: p === 1 ? 'upsert' : 'delete',
          items: chunk.map((e) => (p === 1 ? { id: e.op.id, row: e.op.row } : { id: e.op.id })),
          seqs: chunk.flatMap((e) => e.seqs),
        })
      }
    }
  }
  return steps
}

/** Number of distinct rows waiting to be sent. */
export function pendingRows(ops: readonly OutboxOp[]): number {
  return new Set(ops.map((op) => `${op.table}:${op.id}`)).size
}
