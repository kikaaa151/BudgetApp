import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { todayIso, type IsoDate } from '../core/period'
import { DEFAULT_WINDFALL_SAVINGS_PCT } from '../core/windfall'
import { nowStamp } from '../lib/id'
import { materializeRecurring } from './materialize'
import type { Repository, SpaceKind } from './repository'
import { buildDashboard, type Dashboard } from './selectors'
import { activeSpace, enterSpace, leaveSpace, repositoryFor } from './session'
import { emptyData, type AppData, type Profile, type TableName, type Tables } from './types'

type Status = 'loading' | 'ready' | 'error'
type RowInput<K extends TableName> = Omit<Tables[K], 'updatedAt'> & { updatedAt?: string }

interface DataContextValue {
  space: SpaceKind | null
  status: Status
  error: unknown
  data: AppData
  today: IsoDate
  start(kind: SpaceKind): Promise<void>
  leave(options: { wipe: boolean }): Promise<void>
  reload(): Promise<void>
  restore(data: AppData): Promise<void>
  saveProfile(patch: Partial<Profile>): Promise<void>
  save<K extends TableName>(table: K, rows: RowInput<K> | readonly RowInput<K>[]): Promise<void>
  remove<K extends TableName>(table: K, ids: string | readonly string[]): Promise<void>
}

const DataContext = createContext<DataContextValue | null>(null)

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

export function DataProvider({ children }: { children: ReactNode }) {
  const today = useToday()
  const [space, setSpace] = useState<SpaceKind | null>(() => activeSpace())
  const [status, setStatus] = useState<Status>(space ? 'loading' : 'ready')
  const [error, setError] = useState<unknown>(null)
  const [data, setData] = useState<AppData>(emptyData)
  const repoRef = useRef<Repository | null>(space ? repositoryFor(space) : null)
  const dataRef = useRef(data)
  useEffect(() => {
    dataRef.current = data
  }, [data])

  const load = useCallback(
    async (repo: Repository, { silent = false }: { silent?: boolean } = {}) => {
      if (!silent) setStatus('loading')
      setError(null)
      try {
        let loaded = await repo.load()
        const due = materializeRecurring(loaded, today, nowStamp())
        if (due.expenses.length) {
          await repo.upsert('expenses', due.expenses)
          await repo.upsert('recurring_payments', due.recurring)
          loaded = await repo.load()
        }
        setData(loaded)
        setStatus('ready')
      } catch (e) {
        setError(e)
        setStatus('error')
      }
    },
    [today],
  )

  useEffect(() => {
    if (repoRef.current) void load(repoRef.current)
  }, [load, space])

  const requireRepo = () => {
    if (!repoRef.current) throw new Error('No active data space')
    return repoRef.current
  }

  const value = useMemo<DataContextValue>(
    () => ({
      space,
      status,
      error,
      data,
      today,
      async start(kind) {
        setStatus('loading')
        try {
          repoRef.current = await enterSpace(kind, today)
          setSpace(kind)
        } catch (e) {
          setError(e)
          setStatus('error')
        }
      },
      async leave(options) {
        if (space) await leaveSpace(space, options)
        repoRef.current = null
        setData(emptyData())
        setSpace(null)
        setStatus('ready')
      },
      async reload() {
        if (repoRef.current) await load(repoRef.current)
      },
      async restore(next) {
        const repo = requireRepo()
        await repo.replaceAll(next)
        await load(repo, { silent: true })
      },
      async saveProfile(patch) {
        const repo = requireRepo()
        const stamp = nowStamp()
        const profile: Profile = { ...(dataRef.current.profile ?? DEFAULT_PROFILE(stamp)), ...patch, updatedAt: stamp }
        setData((d) => ({ ...d, profile }))
        try {
          await repo.saveProfile(profile)
        } catch (e) {
          await load(repo)
          throw e
        }
      },
      async save(table, input) {
        const repo = requireRepo()
        const stamp = nowStamp()
        const rows = (Array.isArray(input) ? input : [input]).map((r) => ({ ...r, updatedAt: stamp })) as Tables[typeof table][]
        const ids = new Set(rows.map((r) => r.id))
        setData((d) => ({ ...d, [table]: [...(d[table] as Tables[typeof table][]).filter((r) => !ids.has(r.id)), ...rows] }))
        try {
          await repo.upsert(table, rows)
        } catch (e) {
          await load(repo)
          throw e
        }
      },
      async remove(table, input) {
        const repo = requireRepo()
        const ids = new Set(typeof input === 'string' ? [input] : input)
        setData((d) => ({ ...d, [table]: (d[table] as Tables[typeof table][]).filter((r) => !ids.has(r.id)) }))
        try {
          await repo.remove(table, [...ids])
        } catch (e) {
          await load(repo)
          throw e
        }
      },
    }),
    [space, status, error, data, today, load],
  )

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
