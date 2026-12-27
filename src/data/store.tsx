import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { todayIso, type IsoDate } from '../core/period'
import { DEFAULT_WINDFALL_SAVINGS_PCT } from '../core/windfall'
import { useAuth, type AuthUser } from '../lib/auth'
import { nowStamp } from '../lib/id'
import { supabase } from '../lib/supabase'
import { materializeRecurring } from './materialize'
import type { Repository, SpaceKind } from './repository'
import { buildDashboard, type Dashboard } from './selectors'
import { activeSpace, enterSpace, forgetSpace, leaveSpace, repositoryFor } from './session'
import { SupabaseRepository, SyncError, type RemoteClient, type SyncResult } from './supabaseRepository'
import {
  hasData,
  INITIAL_SYNC,
  migrationHandled,
  PendingChangesError,
  setMigrationHandled,
  type MigrationKind,
  type MigrationOffer,
  type SyncState,
} from './sync'
import { emptyData, type AppData, type Profile, type TableName, type Tables } from './types'

type Status = 'loading' | 'ready' | 'error'
type RowInput<K extends TableName> = Omit<Tables[K], 'updatedAt'> & { updatedAt?: string }

interface DataContextValue {
  space: SpaceKind | null
  status: Status
  error: unknown
  data: AppData
  today: IsoDate
  /** Signed-in Supabase user (cloud space only). */
  user: AuthUser | null
  sync: SyncState
  /** Pending offer to move this device's local data into the account. */
  migration: MigrationKind | null
  start(kind: SpaceKind): Promise<void>
  leave(options: { wipe: boolean }): Promise<void>
  reload(): Promise<void>
  restore(data: AppData): Promise<void>
  saveProfile(patch: Partial<Profile>): Promise<void>
  save<K extends TableName>(table: K, rows: RowInput<K> | readonly RowInput<K>[]): Promise<void>
  remove<K extends TableName>(table: K, ids: string | readonly string[]): Promise<void>
  syncNow(): Promise<void>
  /** Throws PendingChangesError when changes could not be sent, unless `force` is set. */
  signOut(options?: { force?: boolean }): Promise<void>
  deleteAccount(): Promise<void>
  resolveMigration(choice: 'upload' | 'keep'): Promise<void>
}

const DataContext = createContext<DataContextValue | null>(null)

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

function useToday(): IsoDate {
  const [today, setToday] = useState(() => todayIso())
  useEffect(() => {
    const refresh = () => setToday(todayIso())
    const timer = window.setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return today
}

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

export function DataProvider({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const today = useToday()
  const [localSpace, setLocalSpace] = useState<SpaceKind | null>(() => activeSpace())
  const userId = auth.user?.id ?? null
  const space: SpaceKind | null = !auth.ready ? null : userId ? 'cloud' : localSpace

  const repo = useMemo<Repository | null>(() => {
    if (!auth.ready) return null
    if (userId && supabase) return new SupabaseRepository(supabase as unknown as RemoteClient, userId)
    return localSpace ? repositoryFor(localSpace) : null
  }, [auth.ready, userId, localSpace])

  const [statusState, setStatus] = useState<Status>('ready')
  const [loadedRepo, setLoadedRepo] = useState<Repository | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [data, setData] = useState<AppData>(emptyData)
  const [sync, setSync] = useState<SyncState>(INITIAL_SYNC)
  const [migration, setMigration] = useState<MigrationOffer | null>(null)
  // Until the current repository has been loaded once, screens must not see stale or empty data.
  const status: Status = repo && loadedRepo !== repo && statusState !== 'error' ? 'loading' : statusState

  const repoRef = useRef(repo)
  const dataRef = useRef(data)
  const writes = useRef({ version: 0, active: 0 })
  const syncing = useRef<{ repo: SupabaseRepository; promise: Promise<SyncResult | null> } | null>(null)
  const again = useRef(false)
  const debounce = useRef<number | undefined>(undefined)
  useEffect(() => {
    dataRef.current = data
  }, [data])

  /** Re-reads the cache unless a write is in flight (its optimistic state must not be overwritten). */
  const refreshFromCache = useCallback(async (target: Repository) => {
    for (let attempt = 0; attempt < 10; attempt++) {
      const { version } = writes.current
      const loaded = await target.load()
      if (repoRef.current !== target) return
      if (writes.current.active === 0 && writes.current.version === version) {
        setData(loaded)
        return
      }
      await new Promise((resolve) => window.setTimeout(resolve, 100))
    }
  }, [])

  const syncRepo = useCallback(
    (target: SupabaseRepository): Promise<SyncResult | null> => {
      if (syncing.current?.repo === target) {
        again.current = true
        return syncing.current.promise
      }
      const run = async (): Promise<SyncResult | null> => {
        let result: SyncResult | null = null
        do {
          again.current = false
          if (!online()) {
            setSync({ status: 'offline', pending: await target.pendingCount(), rejected: 0 })
            return null
          }
          setSync((s) => ({ ...s, status: 'syncing' }))
          try {
            result = await target.sync()
          } catch (e) {
            const pending = await target.pendingCount().catch(() => 0)
            setSync({ status: e instanceof SyncError && e.kind === 'offline' ? 'offline' : 'error', pending, rejected: 0 })
            return null
          }
          await refreshFromCache(target)
          const pending = await target.pendingCount()
          setSync({ status: result.rejected ? 'error' : 'synced', pending, rejected: result.rejected })
        } while (again.current)
        return result
      }
      const promise = run().finally(() => {
        if (syncing.current?.promise === promise) syncing.current = null
      })
      syncing.current = { repo: target, promise }
      return promise
    },
    [refreshFromCache],
  )

  const load = useCallback(
    async (target: Repository, { silent = false }: { silent?: boolean } = {}) => {
      if (!silent) {
        setStatus('loading')
        setSync(INITIAL_SYNC)
      }
      setError(null)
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
            const result = await syncRepo(target)
            loaded = await target.load()
            if (result) offer = await migrationOffer(target.userId, result.remote)
          } else {
            syncLater = true
          }
        } else {
          const due = materializeRecurring(loaded, today, nowStamp())
          if (due.expenses.length) {
            await target.upsert('expenses', due.expenses)
            await target.upsert('recurring_payments', due.recurring)
            loaded = await target.load()
          }
        }
        if (repoRef.current !== target && repoRef.current !== null) return
        setData(loaded)
        setMigration(offer)
        setLoadedRepo(target)
        setStatus('ready')
        if (syncLater && target instanceof SupabaseRepository) void syncRepo(target)
      } catch (e) {
        setError(e)
        setStatus('error')
      }
    },
    [today, syncRepo],
  )

  useEffect(() => {
    repoRef.current = repo
    if (repoRef.current) void load(repoRef.current)
  }, [load, repo])

  useEffect(() => {
    if (!(repo instanceof SupabaseRepository) || loadedRepo !== repo) return
    const kick = () => void syncRepo(repo)
    const onVisible = () => {
      if (document.visibilityState === 'visible') kick()
    }
    const onOffline = () => setSync((s) => ({ ...s, status: 'offline' }))
    const timer = window.setInterval(onVisible, SYNC_INTERVAL_MS)
    window.addEventListener('online', kick)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(debounce.current)
      window.removeEventListener('online', kick)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [repo, loadedRepo, syncRepo])

  const value = useMemo<DataContextValue>(() => {
    const requireRepo = () => {
      if (!repo) throw new Error('No active data space')
      return repo
    }
    const requireCloud = () => {
      if (!(repo instanceof SupabaseRepository) || !supabase) throw new Error('Not signed in')
      return { target: repo, client: supabase }
    }

    /** Runs a write, keeps the in-flight bookkeeping for refreshFromCache and schedules a sync. */
    const write = async (target: Repository, apply: () => void, persist: () => Promise<void>) => {
      writes.current.version++
      writes.current.active++
      apply()
      try {
        await persist()
      } catch (e) {
        writes.current.active--
        await load(target)
        throw e
      }
      writes.current.active--
      if (target instanceof SupabaseRepository) {
        void target.pendingCount().then((pending) => setSync((s) => ({ ...s, pending })))
        window.clearTimeout(debounce.current)
        debounce.current = window.setTimeout(() => void syncRepo(target), SYNC_DEBOUNCE_MS)
      }
    }

    /** Leaves the cloud space: forget it on this device and sign out. */
    const endCloud = async (target: SupabaseRepository, client: NonNullable<typeof supabase>) => {
      window.clearTimeout(debounce.current)
      forgetSpace()
      setLocalSpace(null)
      await target.clear()
      await client.auth.signOut({ scope: 'local' })
      setData(emptyData())
      setMigration(null)
      setSync(INITIAL_SYNC)
    }

    return {
      space,
      status,
      error,
      data,
      today,
      user: space === 'cloud' ? auth.user : null,
      sync,
      migration: migration?.kind ?? null,
      async start(kind) {
        setStatus('loading')
        try {
          await enterSpace(kind, today)
          setLocalSpace(kind)
        } catch (e) {
          setError(e)
          setStatus('error')
        }
      },
      async leave(options) {
        if (space && space !== 'cloud') await leaveSpace(space, options)
        setData(emptyData())
        setLocalSpace(null)
        setStatus('ready')
      },
      async reload() {
        if (repo) await load(repo)
      },
      async restore(next) {
        const target = requireRepo()
        await target.replaceAll(next)
        await load(target, { silent: true })
      },
      async saveProfile(patch) {
        const target = requireRepo()
        const stamp = nowStamp()
        const profile: Profile = { ...(dataRef.current.profile ?? DEFAULT_PROFILE(stamp)), ...patch, updatedAt: stamp }
        await write(
          target,
          () => setData((d) => ({ ...d, profile })),
          () => target.saveProfile(profile),
        )
      },
      async save(table, input) {
        const target = requireRepo()
        const stamp = nowStamp()
        const rows = (Array.isArray(input) ? input : [input]).map((r) => ({ ...r, updatedAt: stamp })) as Tables[typeof table][]
        const ids = new Set(rows.map((r) => r.id))
        await write(
          target,
          () => setData((d) => ({ ...d, [table]: [...(d[table] as Tables[typeof table][]).filter((r) => !ids.has(r.id)), ...rows] })),
          () => target.upsert(table, rows),
        )
      },
      async remove(table, input) {
        const target = requireRepo()
        const ids = new Set(typeof input === 'string' ? [input] : input)
        await write(
          target,
          () => setData((d) => ({ ...d, [table]: (d[table] as Tables[typeof table][]).filter((r) => !ids.has(r.id)) })),
          () => target.remove(table, [...ids]),
        )
      },
      async syncNow() {
        if (repo instanceof SupabaseRepository) await syncRepo(repo)
      },
      async signOut({ force = false } = {}) {
        const { target, client } = requireCloud()
        window.clearTimeout(debounce.current)
        if (online()) await syncRepo(target)
        const pending = await target.pendingCount()
        if (pending > 0 && !force) throw new PendingChangesError(pending)
        await endCloud(target, client)
      },
      async deleteAccount() {
        const { target, client } = requireCloud()
        const { error: invokeError } = await client.functions.invoke('delete-account', { method: 'POST' })
        if (invokeError) throw invokeError
        setMigrationHandled(target.userId, false)
        await endCloud(target, client)
      },
      async resolveMigration(choice) {
        const { target } = requireCloud()
        if (choice === 'upload' && migration) await target.replaceAll(migration.local)
        setMigrationHandled(target.userId, true)
        setMigration(null)
        await load(target, { silent: true })
      },
    }
  }, [space, status, error, data, today, auth.user, sync, migration, repo, load, syncRepo])

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}

export function useDashboard(): Dashboard {
  const { data, today } = useData()
  return useMemo(() => buildDashboard(data, today), [data, today])
}
