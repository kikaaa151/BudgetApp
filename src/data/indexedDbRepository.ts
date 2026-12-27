import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { OutboxOp, SyncTable } from './outbox'
import type { Repository, SpaceKind } from './repository'
import { TABLES, emptyData, type AppData, type Profile, type TableName, type Tables } from './types'
import { normalizeData } from './normalize'

interface RecordEntry {
  space: string
  table: TableName
  id: string
  row: Tables[TableName]
}

interface BudgetDB extends DBSchema {
  records: { key: [string, TableName, string]; value: RecordEntry; indexes: { byTable: [string, TableName] } }
  profiles: { key: string; value: { space: string; profile: Profile } }
  outbox: { key: number; value: OutboxOp; indexes: { bySpace: string } }
}

const DB_NAME = 'budgetapp'
let dbPromise: Promise<IDBPDatabase<BudgetDB>> | null = null

function db(): Promise<IDBPDatabase<BudgetDB>> {
  dbPromise ??= openDB<BudgetDB>(DB_NAME, 2, {
    upgrade(database, oldVersion) {
      if (oldVersion < 1) {
        const records = database.createObjectStore('records', { keyPath: ['space', 'table', 'id'] })
        records.createIndex('byTable', ['space', 'table'])
        database.createObjectStore('profiles', { keyPath: 'space' })
      }
      if (oldVersion < 2) {
        database.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true }).createIndex('bySpace', 'space')
      }
    },
    blocking() {
      // A newer version was opened in another tab: let it upgrade, reopen on next use.
      void dbPromise?.then((database) => database.close())
      dbPromise = null
    },
  })
  return dbPromise
}

export const PROFILE_ID = 'profile'

type RecordKey = [string, TableName, string]

export class IndexedDbRepository implements Repository {
  readonly kind: SpaceKind
  readonly space: string
  /** When set, every write also appends an operation to the outbox in the same transaction. */
  private readonly tracked: boolean

  constructor(kind: SpaceKind, space: string, { outbox = false }: { outbox?: boolean } = {}) {
    this.kind = kind
    this.space = space
    this.tracked = outbox
  }

  async load(): Promise<AppData> {
    const database = await db()
    const tx = database.transaction(['records', 'profiles'])
    const data = emptyData()
    data.profile = (await tx.objectStore('profiles').get(this.space))?.profile ?? null
    const index = tx.objectStore('records').index('byTable')
    for (const table of TABLES) {
      const entries = await index.getAll([this.space, table])
      ;(data[table] as Tables[typeof table][]) = entries.map((e) => e.row as Tables[typeof table])
    }
    await tx.done
    return normalizeData(data)
  }

  async saveProfile(profile: Profile): Promise<void> {
    const tx = (await db()).transaction(['profiles', 'outbox'], 'readwrite')
    const writes: Promise<unknown>[] = [tx.objectStore('profiles').put({ space: this.space, profile })]
    if (this.tracked) writes.push(tx.objectStore('outbox').add(this.op('profiles', 'upsert', PROFILE_ID, profile)))
    await Promise.all([...writes, tx.done])
  }

  async upsert<K extends TableName>(table: K, rows: readonly Tables[K][]): Promise<void> {
    const tx = (await db()).transaction(['records', 'outbox'], 'readwrite')
    const records = tx.objectStore('records')
    const outbox = tx.objectStore('outbox')
    await Promise.all([
      ...rows.map((row) => records.put({ space: this.space, table, id: row.id, row })),
      ...(this.tracked ? rows.map((row) => outbox.add(this.op(table, 'upsert', row.id, row))) : []),
      tx.done,
    ])
  }

  async remove<K extends TableName>(table: K, ids: readonly string[]): Promise<void> {
    const tx = (await db()).transaction(['records', 'outbox'], 'readwrite')
    const records = tx.objectStore('records')
    const outbox = tx.objectStore('outbox')
    await Promise.all([
      ...ids.map((id) => records.delete([this.space, table, id])),
      ...(this.tracked ? ids.map((id) => outbox.add(this.op(table, 'delete', id))) : []),
      tx.done,
    ])
  }

  async replaceAll(data: AppData): Promise<void> {
    await this.writeAll(data, { keepPending: false })
  }

  /**
   * Replaces the cached data with `data` (e.g. freshly pulled from the server), but keeps local rows
   * that still have pending outbox operations, so offline edits are never lost.
   */
  async mergeRemote(data: AppData): Promise<void> {
    await this.writeAll(data, { keepPending: true })
  }

  private async writeAll(data: AppData, { keepPending }: { keepPending: boolean }): Promise<void> {
    const database = await db()
    const tx = database.transaction(['records', 'profiles', 'outbox'], 'readwrite')
    const records = tx.objectStore('records')
    const profiles = tx.objectStore('profiles')
    try {
      const pending = new Set<string>()
      if (keepPending) {
        for (const op of await tx.objectStore('outbox').index('bySpace').getAll(this.space)) pending.add(`${op.table}:${op.id}`)
      }
      const keys = (await Promise.all(TABLES.map((table) => records.index('byTable').getAllKeys([this.space, table])))).flat()
      for (const key of keys as RecordKey[]) {
        if (!pending.has(`${key[1]}:${key[2]}`)) await records.delete(key)
      }
      if (!pending.has(`profiles:${PROFILE_ID}`)) {
        await profiles.delete(this.space)
        if (data.profile) await profiles.put({ space: this.space, profile: data.profile })
      }
      for (const table of TABLES) {
        for (const row of data[table] as Tables[typeof table][]) {
          if (!pending.has(`${table}:${row.id}`)) await records.put({ space: this.space, table, id: row.id, row })
        }
      }
      await tx.done
    } catch (error) {
      try {
        tx.abort()
      } catch {
        // already aborted by the failing request
      }
      await tx.done.catch(() => undefined)
      throw error
    }
  }

  async clear(): Promise<void> {
    const database = await db()
    const tx = database.transaction(['records', 'profiles', 'outbox'], 'readwrite')
    const index = tx.objectStore('records').index('byTable')
    for (const table of TABLES) {
      for (const key of await index.getAllKeys([this.space, table])) await tx.objectStore('records').delete(key)
    }
    await tx.objectStore('profiles').delete(this.space)
    for (const key of await tx.objectStore('outbox').index('bySpace').getAllKeys(this.space)) await tx.objectStore('outbox').delete(key)
    await tx.done
  }

  /** Pending outbox operations in the order they were written. */
  async pendingOps(): Promise<OutboxOp[]> {
    const ops = await (await db()).getAllFromIndex('outbox', 'bySpace', this.space)
    return ops.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0))
  }

  async ackOps(seqs: readonly number[]): Promise<void> {
    if (!seqs.length) return
    const tx = (await db()).transaction('outbox', 'readwrite')
    await Promise.all([...seqs.map((seq) => tx.store.delete(seq)), tx.done])
  }

  async clearOutbox(): Promise<void> {
    const tx = (await db()).transaction('outbox', 'readwrite')
    const keys = await tx.store.index('bySpace').getAllKeys(this.space)
    await Promise.all([...keys.map((key) => tx.store.delete(key)), tx.done])
  }

  private op(table: SyncTable, op: OutboxOp['op'], id: string, row?: unknown): OutboxOp {
    return row === undefined ? { space: this.space, table, op, id } : { space: this.space, table, op, id, row }
  }
}
