import { computed, DestroyRef, effect, inject, Injectable, signal, untracked } from '@angular/core'
import { todayIso, type IsoDate } from '../../core/period'
import { DEFAULT_WINDFALL_SAVINGS_PCT } from '../../core/windfall'
import { materializeRecurring } from '../../data/materialize'
import type { Repository, SpaceKind } from '../../data/repository'
import { buildDashboard, type Dashboard } from '../../data/selectors'
import { activeSpace, enterSpace, forgetSpace, leaveSpace, repositoryFor } from '../../data/session'
import { SupabaseRepository, SyncError, type RemoteClient, type SyncResult } from '../../data/supabaseRepository'
import {
  hasData,
  INITIAL_SYNC,
  migrationHandled,
  PendingChangesError,
  setMigrationHandled,
  type MigrationKind,
  type MigrationOffer,
  type SyncState,
} from '../../data/sync'
import { emptyData, type AppData, type Profile, type TableName, type Tables } from '../../data/types'
import { nowStamp } from '../../lib/id'
import { supabase } from '../../lib/supabase'
import { AuthService, type AuthUser } from './auth.service'

export type Status = 'loading' | 'ready' | 'error'
export type RowInput<K extends TableName> = Omit<Tables[K], 'updatedAt'> & { updatedAt?: string }

const SYNC_DEBOUNCE_MS = 1000
const SYNC_INTERVAL_MS = 5 * 60_000

const DEFAULT_PROFILE = (stamp: string): Profile => ({
  payday: 1,
  savingsPct: 20,
  windfallSavingsPct: DEFAULT_WINDFALL_SAVINGS_PCT,
  onboardingDone: false,
  language: 'sk',
  createdAt: stamp,
  updatedAt: stamp,
})

const online = () => navigator.onLine !== false

/** Offer to move local data into the account once per user, when this device has a local space with data. */
async function migrationOffer(userId: string, remote: AppData): Promise<MigrationOffer | null> {
  if (migrationHandled(userId)) return null
  const local = activeSpace() === 'local' ? await repositoryFor('local').load() : null
  if (!local || !hasData(local)) {
    setMigrationHandled(userId, true)
    return null
  }
  return { kind: remote.profile ? 'keep' : 'upload', local }
}

/**
 * App data for the active space (demo, local or cloud). Port of the React DataProvider:
 * optimistic writes, write bookkeeping so a sync never overwrites in-flight changes,
 * debounced / periodic / online / visibility sync and the local-to-account migration offer.
 */
@Injectable({ providedIn: 'root' })
export class DataStore {
  private readonly auth = inject(AuthService)

  private readonly localSpace = signal<SpaceKind | null>(activeSpace())
  private readonly userId = computed(() => this.auth.user()?.id ?? null)

  readonly today = signal<IsoDate>(todayIso())
  readonly space = computed<SpaceKind | null>(() => (!this.auth.ready() ? null : this.userId() ? 'cloud' : this.localSpace()))

  private readonly repo = computed<Repository | null>(() => {
    if (!this.auth.ready()) return null
    const userId = this.userId()
    if (userId && supabase) return new SupabaseRepository(supabase as unknown as RemoteClient, userId)
    const local = this.localSpace()
    return local ? repositoryFor(local) : null
  })

  private readonly statusState = signal<Status>('ready')
  private readonly loadedRepo = signal<Repository | null>(null)
  readonly error = signal<unknown>(null)
  readonly data = signal<AppData>(emptyData())
  readonly sync = signal<SyncState>(INITIAL_SYNC)
  private readonly migrationState = signal<MigrationOffer | null>(null)

  /** Until the current repository has been loaded once, screens must not see stale or empty data. */
  readonly status = computed<Status>(() => {
    const repo = this.repo()
    const state = this.statusState()
    return repo && this.loadedRepo() !== repo && state !== 'error' ? 'loading' : state
  })
  /** Signed-in Supabase user (cloud space only). */
  readonly user = computed<AuthUser | null>(() => (this.space() === 'cloud' ? this.auth.user() : null))
  /** Pending offer to move this device's local data into the account. */
  readonly migration = computed<MigrationKind | null>(() => this.migrationState()?.kind ?? null)
  readonly dashboard = computed<Dashboard>(() => buildDashboard(this.data(), this.today()))

  private repoRef: Repository | null = null
  private readonly writes = { version: 0, active: 0 }
  private syncing: { repo: SupabaseRepository; promise: Promise<SyncResult | null> } | null = null
  private again = false
  private debounce: number | undefined

  constructor() {
    const refreshToday = () => this.today.set(todayIso())
    const timer = window.setInterval(refreshToday, 60_000)
    document.addEventListener('visibilitychange', refreshToday)
    inject(DestroyRef).onDestroy(() => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshToday)
    })

    // Reload whenever the repository changes (and on a new day, so recurring expenses get materialized).
    effect(() => {
      const repo = this.repo()
      this.today()
      untracked(() => {
        this.repoRef = repo
        if (repo) void this.load(repo)
      })
    })

    effect((onCleanup) => {
      const repo = this.repo()
      if (!(repo instanceof SupabaseRepository) || this.loadedRepo() !== repo) return
      const kick = () => void this.syncRepo(repo)
      const onVisible = () => {
        if (document.visibilityState === 'visible') kick()
      }
      const onOffline = () => this.sync.update((s) => ({ ...s, status: 'offline' }))
      const interval = window.setInterval(onVisible, SYNC_INTERVAL_MS)
      window.addEventListener('online', kick)
      window.addEventListener('offline', onOffline)
      document.addEventListener('visibilitychange', onVisible)
      onCleanup(() => {
        window.clearInterval(interval)
        window.clearTimeout(this.debounce)
        window.removeEventListener('online', kick)
        window.removeEventListener('offline', onOffline)
        document.removeEventListener('visibilitychange', onVisible)
      })
    })
  }

  /** Re-reads the cache unless a write is in flight (its optimistic state must not be overwritten). */
  private async refreshFromCache(target: Repository): Promise<void> {
    for (let attempt = 0; attempt < 10; attempt++) {
      const { version } = this.writes
      const loaded = await target.load()
      if (this.repoRef !== target) return
      if (this.writes.active === 0 && this.writes.version === version) {
        this.data.set(loaded)
        return
      }
      await new Promise((resolve) => window.setTimeout(resolve, 100))
    }
  }

  private syncRepo(target: SupabaseRepository): Promise<SyncResult | null> {
    if (this.syncing?.repo === target) {
      this.again = true
      return this.syncing.promise
    }
    const run = async (): Promise<SyncResult | null> => {
      let result: SyncResult | null = null
      do {
        this.again = false
        if (!online()) {
          this.sync.set({ status: 'offline', pending: await target.pendingCount(), rejected: 0 })
          return null
        }
        this.sync.update((s) => ({ ...s, status: 'syncing' }))
        try {
          result = await target.sync()
        } catch (e) {
          const pending = await target.pendingCount().catch(() => 0)
          this.sync.set({ status: e instanceof SyncError && e.kind === 'offline' ? 'offline' : 'error', pending, rejected: 0 })
          return null
        }
        await this.refreshFromCache(target)
        const pending = await target.pendingCount()
        this.sync.set({ status: result.rejected ? 'error' : 'synced', pending, rejected: result.rejected })
      } while (this.again)
      return result
    }
    const promise = run().finally(() => {
      if (this.syncing?.promise === promise) this.syncing = null
    })
    this.syncing = { repo: target, promise }
    return promise
  }

  private async load(target: Repository, { silent = false }: { silent?: boolean } = {}): Promise<void> {
    if (!silent) {
      this.statusState.set('loading')
      this.sync.set(INITIAL_SYNC)
    }
    this.error.set(null)
    try {
      let loaded = await target.load()
      let offer: MigrationOffer | null = null
      let syncLater = false
      if (target instanceof SupabaseRepository) {
        // Demo data is never moved into an account.
        if (activeSpace() === 'demo') await leaveSpace('demo', { wipe: true })
        // Recurring expenses are created by the server (materialize_my_recurring) during sync.
        const needsRemote = !loaded.profile || (!migrationHandled(target.userId) && activeSpace() === 'local')
        if (needsRemote) {
          const result = await this.syncRepo(target)
          loaded = await target.load()
          if (result) offer = await migrationOffer(target.userId, result.remote)
        } else {
          syncLater = true
        }
      } else {
        const due = materializeRecurring(loaded, this.today(), nowStamp())
        if (due.expenses.length) {
          await target.upsert('expenses', due.expenses)
          await target.upsert('recurring_payments', due.recurring)
          loaded = await target.load()
        }
      }
      if (this.repoRef !== target && this.repoRef !== null) return
      this.data.set(loaded)
      this.migrationState.set(offer)
      this.loadedRepo.set(target)
      this.statusState.set('ready')
      if (syncLater && target instanceof SupabaseRepository) void this.syncRepo(target)
    } catch (e) {
      this.error.set(e)
      this.statusState.set('error')
    }
  }

  private requireRepo(): Repository {
    const repo = this.repo()
    if (!repo) throw new Error('No active data space')
    return repo
  }

  private requireCloud() {
    const repo = this.repo()
    if (!(repo instanceof SupabaseRepository) || !supabase) throw new Error('Not signed in')
    return { target: repo, client: supabase }
  }

  /** Runs a write, keeps the in-flight bookkeeping for refreshFromCache and schedules a sync. */
  private async write(target: Repository, apply: () => void, persist: () => Promise<void>): Promise<void> {
    this.writes.version++
    this.writes.active++
    apply()
    try {
      await persist()
    } catch (e) {
      this.writes.active--
      await this.load(target)
      throw e
    }
    this.writes.active--
    if (target instanceof SupabaseRepository) {
      void target.pendingCount().then((pending) => this.sync.update((s) => ({ ...s, pending })))
      window.clearTimeout(this.debounce)
      this.debounce = window.setTimeout(() => void this.syncRepo(target), SYNC_DEBOUNCE_MS)
    }
  }

  /** Leaves the cloud space: forget it on this device and sign out. */
  private async endCloud(target: SupabaseRepository, client: NonNullable<typeof supabase>): Promise<void> {
    window.clearTimeout(this.debounce)
    forgetSpace()
    this.localSpace.set(null)
    await target.clear()
    await client.auth.signOut({ scope: 'local' })
    this.data.set(emptyData())
    this.migrationState.set(null)
    this.sync.set(INITIAL_SYNC)
  }

  async start(kind: SpaceKind): Promise<void> {
    this.statusState.set('loading')
    try {
      await enterSpace(kind, this.today())
      this.localSpace.set(kind)
    } catch (e) {
      this.error.set(e)
      this.statusState.set('error')
    }
  }

  async leave(options: { wipe: boolean }): Promise<void> {
    const space = this.space()
    if (space && space !== 'cloud') await leaveSpace(space, options)
    this.data.set(emptyData())
    this.localSpace.set(null)
    this.statusState.set('ready')
  }

  async reload(): Promise<void> {
    const repo = this.repo()
    if (repo) await this.load(repo)
  }

  async restore(next: AppData): Promise<void> {
    const target = this.requireRepo()
    await target.replaceAll(next)
    await this.load(target, { silent: true })
  }

  async saveProfile(patch: Partial<Profile>): Promise<void> {
    const target = this.requireRepo()
    const stamp = nowStamp()
    const profile: Profile = { ...(this.data().profile ?? DEFAULT_PROFILE(stamp)), ...patch, updatedAt: stamp }
    await this.write(
      target,
      () => this.data.update((d) => ({ ...d, profile })),
      () => target.saveProfile(profile),
    )
  }

  async save<K extends TableName>(table: K, input: RowInput<K> | readonly RowInput<K>[]): Promise<void> {
    const target = this.requireRepo()
    const stamp = nowStamp()
    const rows = (Array.isArray(input) ? input : [input]).map((r) => ({ ...r, updatedAt: stamp })) as Tables[K][]
    const ids = new Set(rows.map((r) => r.id))
    await this.write(
      target,
      () => this.data.update((d) => ({ ...d, [table]: [...(d[table] as Tables[K][]).filter((r) => !ids.has(r.id)), ...rows] })),
      () => target.upsert(table, rows),
    )
  }

  async remove<K extends TableName>(table: K, input: string | readonly string[]): Promise<void> {
    const target = this.requireRepo()
    const ids = new Set(typeof input === 'string' ? [input] : input)
    await this.write(
      target,
      () => this.data.update((d) => ({ ...d, [table]: (d[table] as Tables[K][]).filter((r) => !ids.has(r.id)) })),
      () => target.remove(table, [...ids]),
    )
  }

  async syncNow(): Promise<void> {
    const repo = this.repo()
    if (repo instanceof SupabaseRepository) await this.syncRepo(repo)
  }

  /** Throws PendingChangesError when changes could not be sent, unless `force` is set. */
  async signOut({ force = false }: { force?: boolean } = {}): Promise<void> {
    const { target, client } = this.requireCloud()
    window.clearTimeout(this.debounce)
    if (online()) await this.syncRepo(target)
    const pending = await target.pendingCount()
    if (pending > 0 && !force) throw new PendingChangesError(pending)
    await this.endCloud(target, client)
  }

  async deleteAccount(): Promise<void> {
    const { target, client } = this.requireCloud()
    const { error } = await client.functions.invoke('delete-account', { method: 'POST' })
    if (error) throw error
    setMigrationHandled(target.userId, false)
    await this.endCloud(target, client)
  }

  async resolveMigration(choice: 'upload' | 'keep'): Promise<void> {
    const { target } = this.requireCloud()
    const offer = this.migrationState()
    if (choice === 'upload' && offer) await target.replaceAll(offer.local)
    setMigrationHandled(target.userId, true)
    this.migrationState.set(null)
    await this.load(target, { silent: true })
  }
}
