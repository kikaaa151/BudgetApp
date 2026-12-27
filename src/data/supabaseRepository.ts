import { IndexedDbRepository } from './indexedDbRepository'
import { CONFLICT_TARGET, fromDbData, toDb, toReplacePayload } from './mapping'
import { pendingRows, planPush, type PushStep } from './outbox'
import type { Repository } from './repository'
import { TABLES, type AppData, type Profile, type TableName, type Tables } from './types'

type DbRow = Record<string, unknown>

export interface RemoteError {
  message: string
  code?: string
}

export interface RemoteResult<T> {
  data: T | null
  error: RemoteError | null
  status: number
}

type Thenable<T> = PromiseLike<RemoteResult<T>>

interface SelectBuilder extends Thenable<DbRow[]> {
  order(column: string): SelectBuilder
  range(from: number, to: number): SelectBuilder
  limit(count: number): SelectBuilder
}

/** The part of the Supabase client the repository needs (kept small so tests can mock it). */
export interface RemoteClient {
  from(table: string): {
    select(columns: string): SelectBuilder
    upsert(rows: DbRow[], options: { onConflict: string; defaultToNull: boolean }): Thenable<unknown>
    delete(): { in(column: string, values: readonly string[]): Thenable<unknown> }
  }
  rpc(fn: string, args?: DbRow): Thenable<unknown>
}

export type SyncErrorKind = 'offline' | 'auth' | 'server' | 'rejected'

export class SyncError extends Error {
  readonly kind: SyncErrorKind
  readonly code: string | undefined

  constructor(kind: SyncErrorKind, message: string = kind, code?: string) {
    super(message)
    this.name = 'SyncError'
    this.kind = kind
    this.code = code
  }
}

export interface SyncResult {
  /** Rows the server refused permanently (e.g. a constraint); they are dropped from the outbox. */
  rejected: number
  /** Data on the server after the sync. */
  remote: AppData
}

export const PAGE_SIZE = 1000
const DELETE_CHUNK = 100

function isOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false
}

function classify(result: RemoteResult<unknown>): SyncError | null {
  if (!result.error) return null
  const { status } = result
  const { message, code } = result.error
  if (status === 0) return new SyncError('offline', message, code)
  if (status === 401) return new SyncError('auth', message, code)
  if (status === 408 || status === 429 || status >= 500) return new SyncError('server', message, code)
  return new SyncError('rejected', message, code)
}

function check<T>(result: RemoteResult<T>): T | null {
  const error = classify(result)
  if (error) throw error
  return result.data
}

export class SupabaseRepository implements Repository {
  readonly kind = 'cloud' as const
  readonly space: string
  readonly userId: string
  private readonly client: RemoteClient
  private readonly cache: IndexedDbRepository

  constructor(client: RemoteClient, userId: string) {
    this.client = client
    this.userId = userId
    this.space = `cloud:${userId}`
    this.cache = new IndexedDbRepository('cloud', this.space, { outbox: true })
  }

  load(): Promise<AppData> {
    return this.cache.load()
  }

  saveProfile(profile: Profile): Promise<void> {
    return this.cache.saveProfile(profile)
  }

  upsert<K extends TableName>(table: K, rows: readonly Tables[K][]): Promise<void> {
    return this.cache.upsert(table, rows)
  }

  remove<K extends TableName>(table: K, ids: readonly string[]): Promise<void> {
    return this.cache.remove(table, ids)
  }

  /** Restore / upload: replaces everything on the server atomically, then refreshes the cache. */
  async replaceAll(data: AppData): Promise<void> {
    if (!isOnline()) throw new SyncError('offline')
    check(await this.client.rpc('replace_my_data', { payload: toReplacePayload(data) }))
    await this.cache.clearOutbox()
    await this.pull()
  }

  clear(): Promise<void> {
    return this.cache.clear()
  }

  async pendingCount(): Promise<number> {
    return pendingRows(await this.cache.pendingOps())
  }

  /** Push the outbox, let the server create due recurring expenses, then pull everything. */
  async sync(): Promise<SyncResult> {
    if (!isOnline()) throw new SyncError('offline')
    const rejected = await this.push()
    const materialized = classify(await this.client.rpc('materialize_my_recurring'))
    if (materialized && materialized.kind !== 'rejected') throw materialized
    const remote = await this.pull()
    return { rejected, remote }
  }

  /** Returns the number of rows the server rejected permanently. */
  async push(): Promise<number> {
    let rejected = 0
    for (const step of planPush(await this.cache.pendingOps())) {
      const error = await this.send(step)
      if (error?.kind === 'rejected' && step.items.length > 1) {
        for (const item of step.items) {
          const single = await this.send({ ...step, items: [item] })
          if (single && single.kind !== 'rejected') throw single
          if (single) rejected++
        }
      } else if (error?.kind === 'rejected') {
        rejected++
      } else if (error) {
        throw error
      }
      await this.cache.ackOps(step.seqs)
    }
    return rejected
  }

  async pull(): Promise<AppData> {
    const [profiles, ...rows] = await Promise.all([
      this.client
        .from('profiles')
        .select('*')
        .limit(1)
        .then((r) => check(r)),
      ...TABLES.map((table) => this.fetchAll(table)),
    ])
    const remote = fromDbData(profiles?.[0] ?? null, Object.fromEntries(TABLES.map((t, i) => [t, rows[i] ?? []])))
    await this.cache.mergeRemote(remote)
    return remote
  }

  private async fetchAll(table: TableName): Promise<DbRow[]> {
    const rows: DbRow[] = []
    for (let from = 0; ; from += PAGE_SIZE) {
      const page = check(await this.client.from(table).select('*').order('id').range(from, from + PAGE_SIZE - 1)) ?? []
      rows.push(...page)
      if (page.length < PAGE_SIZE) return rows
    }
  }

  private async send(step: PushStep): Promise<SyncError | null> {
    const query = this.client.from(step.table)
    if (step.op === 'upsert') {
      const rows = step.items.map(({ row }) => ({ ...toDb(step.table, row as object), user_id: this.userId }))
      return classify(await query.upsert(rows, { onConflict: CONFLICT_TARGET[step.table], defaultToNull: false }))
    }
    const ids = step.items.map((i) => i.id)
    for (let i = 0; i < ids.length; i += DELETE_CHUNK) {
      const error = classify(await this.client.from(step.table).delete().in('id', ids.slice(i, i + DELETE_CHUNK)))
      if (error) return error
    }
    return null
  }
}
