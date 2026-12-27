import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Repository, SpaceKind } from './repository'
import { TABLES, emptyData, type AppData, type Profile, type TableName, type Tables } from './types'

interface RecordEntry {
  space: string
  table: TableName
  id: string
  row: Tables[TableName]
}

interface BudgetDB extends DBSchema {
  records: { key: [string, TableName, string]; value: RecordEntry; indexes: { byTable: [string, TableName] } }
  profiles: { key: string; value: { space: string; profile: Profile } }
}

const DB_NAME = 'budgetapp'
let dbPromise: Promise<IDBPDatabase<BudgetDB>> | null = null

function db(): Promise<IDBPDatabase<BudgetDB>> {
  dbPromise ??= openDB<BudgetDB>(DB_NAME, 1, {
    upgrade(database) {
      const records = database.createObjectStore('records', { keyPath: ['space', 'table', 'id'] })
      records.createIndex('byTable', ['space', 'table'])
      database.createObjectStore('profiles', { keyPath: 'space' })
    },
  })
  return dbPromise
}

export class IndexedDbRepository implements Repository {
  readonly kind: SpaceKind
  readonly space: string

  constructor(kind: SpaceKind, space: string) {
    this.kind = kind
    this.space = space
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
    return data
  }

  async saveProfile(profile: Profile): Promise<void> {
    await (await db()).put('profiles', { space: this.space, profile })
  }

  async upsert<K extends TableName>(table: K, rows: readonly Tables[K][]): Promise<void> {
    const tx = (await db()).transaction('records', 'readwrite')
    await Promise.all([...rows.map((row) => tx.store.put({ space: this.space, table, id: row.id, row })), tx.done])
  }

  async remove<K extends TableName>(table: K, ids: readonly string[]): Promise<void> {
    const tx = (await db()).transaction('records', 'readwrite')
    await Promise.all([...ids.map((id) => tx.store.delete([this.space, table, id])), tx.done])
  }

  async replaceAll(data: AppData): Promise<void> {
    const database = await db()
    const tx = database.transaction(['records', 'profiles'], 'readwrite')
    const records = tx.objectStore('records')
    const profiles = tx.objectStore('profiles')
    try {
      const keys = (await Promise.all(TABLES.map((table) => records.index('byTable').getAllKeys([this.space, table])))).flat()
      for (const key of keys) await records.delete(key)
      await profiles.delete(this.space)
      if (data.profile) await profiles.put({ space: this.space, profile: data.profile })
      for (const table of TABLES) {
        for (const row of data[table] as Tables[typeof table][]) await records.put({ space: this.space, table, id: row.id, row })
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
    const tx = database.transaction(['records', 'profiles'], 'readwrite')
    const index = tx.objectStore('records').index('byTable')
    for (const table of TABLES) {
      for (const key of await index.getAllKeys([this.space, table])) await tx.objectStore('records').delete(key)
    }
    await tx.objectStore('profiles').delete(this.space)
    await tx.done
  }
}
