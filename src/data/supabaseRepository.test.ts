import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { planPush, type OutboxOp } from './outbox'
import { PAGE_SIZE, SupabaseRepository, SyncError, type RemoteClient, type RemoteResult } from './supabaseRepository'
import type { CategoryRow, ExpenseRow, Profile } from './types'

type DbRow = Record<string, unknown>
const ok = (data: unknown = null): RemoteResult<unknown> => ({ data, error: null, status: 200 })

let users = 0
function setup({ fail }: { fail?: (call: string) => RemoteResult<unknown> | null } = {}) {
  const server: Record<string, DbRow[]> = {}
  const calls: string[] = []
  const respond = (call: string, apply: () => unknown) => {
    calls.push(call)
    const failure = fail?.(call)
    return Promise.resolve(failure ?? ok(apply()))
  }
  const client = {
    from(table: string) {
      return {
        select() {
          let offset = 0
          let limit = Infinity
          const builder = {
            order: () => builder,
            range(from: number, to: number) {
              offset = from
              limit = to - from + 1
              return builder
            },
            limit(n: number) {
              limit = n
              return builder
            },
            then(resolve: (r: RemoteResult<unknown>) => unknown, reject?: (e: unknown) => unknown) {
              return respond(`select ${table} ${offset}`, () => (server[table] ?? []).slice(offset, offset + limit)).then(resolve, reject)
            },
          }
          return builder
        },
        upsert(rows: DbRow[], options: { onConflict: string }) {
          return respond(`upsert ${table} ${rows.map((r) => r.id ?? 'profile').join(',')} on ${options.onConflict}`, () => {
            const list = (server[table] ??= [])
            for (const row of rows) {
              const index = list.findIndex((r) => r.id === row.id)
              if (index >= 0) list[index] = row
              else list.push(row)
            }
          })
        },
        delete() {
          return {
            in(_column: string, ids: string[]) {
              return respond(`delete ${table} ${ids.join(',')}`, () => {
                server[table] = (server[table] ?? []).filter((r) => !ids.includes(r.id as string))
              })
            },
          }
        },
      }
    },
    rpc(fn: string) {
      return respond(`rpc ${fn}`, () => 0)
    },
  } as unknown as RemoteClient
  const userId = `user-${++users}`
  return { server, calls, repo: new SupabaseRepository(client, userId), userId }
}

const category = (id: string): CategoryRow => ({ id, updatedAt: 't', key: 'food', name: 'Jedlo', priority: 'high', minCents: 0, baseShare: 25 })
const expense = (id: string, patch: Partial<ExpenseRow> = {}): ExpenseRow => ({
  id,
  updatedAt: '2026-12-27T10:00:00.000Z',
  amountCents: 100,
  description: 'x',
  categoryId: 'c1',
  spentOn: '2026-12-27',
  source: 'manual',
  recurringId: null,
  importHash: null,
  accountId: null,
  balanceAt: null,
  ...patch,
})

describe('planPush', () => {
  const op = (seq: number, table: OutboxOp['table'], kind: OutboxOp['op'], id: string, row?: unknown): OutboxOp => ({ seq, space: 's', table, op: kind, id, row })

  it('collapses operations on the same row into the last one', () => {
    const steps = planPush([op(1, 'expenses', 'upsert', 'e1', { v: 1 }), op(2, 'expenses', 'upsert', 'e2', { v: 1 }), op(3, 'expenses', 'upsert', 'e1', { v: 2 })])
    expect(steps).toEqual([{ table: 'expenses', op: 'upsert', items: [{ id: 'e1', row: { v: 2 } }, { id: 'e2', row: { v: 1 } }], seqs: [1, 3, 2] }])
  })

  it('turns upsert + delete into a single delete', () => {
    const steps = planPush([op(1, 'goals', 'upsert', 'g', {}), op(2, 'goals', 'delete', 'g')])
    expect(steps).toEqual([{ table: 'goals', op: 'delete', items: [{ id: 'g' }], seqs: [1, 2] }])
  })

  it('orders leaf deletes, then upserts parent → child, then other deletes child → parent', () => {
    const steps = planPush([
      op(1, 'expenses', 'upsert', 'e', {}),
      op(2, 'categories', 'delete', 'old'),
      op(3, 'categories', 'upsert', 'new', {}),
      op(4, 'expenses', 'delete', 'gone'),
      op(5, 'recurring_payments', 'delete', 'r'),
      op(6, 'profiles', 'upsert', 'profile', {}),
    ])
    expect(steps.map((s) => `${s.op} ${s.table}`)).toEqual([
      'delete expenses',
      'upsert profiles',
      'upsert categories',
      'upsert expenses',
      'delete recurring_payments',
      'delete categories',
    ])
  })
})

describe('SupabaseRepository', () => {
  it('writes to the cache immediately and keeps the change in the outbox', async () => {
    const { repo, calls } = setup()
    await repo.upsert('expenses', [expense('e1')])
    expect((await repo.load()).expenses).toHaveLength(1)
    expect(await repo.pendingCount()).toBe(1)
    expect(calls).toEqual([])
  })

  it('pushes coalesced changes in FK-safe order, materializes, then pulls', async () => {
    const { repo, calls, server, userId } = setup()
    await repo.upsert('expenses', [expense('e1', { categoryId: 'c1' })])
    await repo.upsert('categories', [category('c1')])
    await repo.upsert('expenses', [expense('e1', { amountCents: 250, categoryId: 'c1' })])
    await repo.upsert('expenses', [expense('e2')])
    await repo.remove('expenses', ['e2'])
    const profile: Profile = { payday: 1, savingsPct: 20, windfallSavingsPct: 70, onboardingDone: true, language: 'sk', createdAt: 'a', updatedAt: 'b' }
    await repo.saveProfile(profile)
    expect(await repo.pendingCount()).toBe(4)

    const result = await repo.sync()
    expect(result.rejected).toBe(0)
    const writes = calls.filter((c) => !c.startsWith('select'))
    expect(writes).toEqual([
      'delete expenses e2',
      'upsert profiles profile on user_id',
      'upsert categories c1 on id',
      'upsert expenses e1 on id',
      'rpc materialize_my_recurring',
    ])
    expect(calls.indexOf('rpc materialize_my_recurring')).toBeLessThan(calls.findIndex((c) => c.startsWith('select')))
    expect(server.expenses).toEqual([expect.objectContaining({ id: 'e1', amount_cents: 250, category_id: 'c1', user_id: userId })])
    expect(server.expenses![0]).not.toHaveProperty('amountCents')
    expect(await repo.pendingCount()).toBe(0)
    expect((await repo.load()).expenses.map((e) => e.amountCents)).toEqual([250])
    expect((await repo.load()).profile).toMatchObject({ payday: 1, onboardingDone: true })
  })

  it('pull replaces the cache but keeps rows with pending changes', async () => {
    const { repo, server } = setup()
    server.expenses = [{ id: 'remote', amount_cents: 500, category_id: 'c1', spent_on: '2026-12-01', updated_at: '2026-12-01T00:00:00Z', user_id: 'u' }]
    await repo.upsert('expenses', [expense('local')])
    await repo.pull()
    expect((await repo.load()).expenses.map((e) => e.id).sort()).toEqual(['local', 'remote'])

    await repo.remove('expenses', ['remote'])
    await repo.pull()
    expect((await repo.load()).expenses.map((e) => e.id)).toEqual(['local'])
  })

  it('paginates pulls by 1000 rows', async () => {
    const { repo, server, calls } = setup()
    server.expenses = Array.from({ length: PAGE_SIZE * 2 + 5 }, (_, i) => ({ id: `e${i}`, amount_cents: 1, category_id: 'c', spent_on: '2026-12-01' }))
    await repo.pull()
    expect(calls.filter((c) => c.startsWith('select expenses'))).toEqual(['select expenses 0', 'select expenses 1000', 'select expenses 2000'])
    expect((await repo.load()).expenses).toHaveLength(PAGE_SIZE * 2 + 5)
  })

  it('keeps the outbox when offline and drops rows the server rejects', async () => {
    let offline = true
    const { repo, calls } = setup({
      fail: (call) => {
        if (offline) return { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 }
        if (call.startsWith('upsert expenses') && call.includes('bad')) return { data: null, error: { message: 'fk', code: '23503' }, status: 409 }
        return null
      },
    })
    await repo.upsert('expenses', [expense('good'), expense('bad')])
    await expect(repo.sync()).rejects.toMatchObject({ kind: 'offline' } satisfies Partial<SyncError>)
    expect(await repo.pendingCount()).toBe(2)

    offline = false
    const result = await repo.sync()
    expect(result.rejected).toBe(1)
    expect(calls).toContain('upsert expenses good,bad on id')
    expect(calls).toContain('upsert expenses good on id')
    expect(await repo.pendingCount()).toBe(0)
  })

  it('restores through replace_my_data and clears the outbox', async () => {
    const { repo, calls } = setup()
    await repo.upsert('expenses', [expense('pending')])
    await repo.replaceAll({ ...(await repo.load()), expenses: [] })
    expect(calls[0]).toBe('rpc replace_my_data')
    expect(await repo.pendingCount()).toBe(0)
    expect((await repo.load()).expenses).toEqual([])
  })
})
