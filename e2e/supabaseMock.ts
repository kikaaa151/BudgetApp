import type { Page, Request } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const SUPABASE = 'https://mock-supabase.test'
export const PUBLISHABLE_KEY = 'sb_publishable_test'

type Row = Record<string, unknown>

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

/** In-memory stand-in for Supabase Auth + PostgREST, enough for supabase-js in the app. */
export async function mockSupabase(page: Page) {
  const tables = new Map<string, Row[]>()
  const requests: Request[] = []
  const rpcCalls: string[] = []
  let user: { id: string; email: string } | null = null

  const session = () => {
    const now = Math.floor(Date.now() / 1000)
    const claims = { sub: user!.id, email: user!.email, role: 'authenticated', aud: 'authenticated', exp: now + 3600, iat: now }
    return {
      access_token: `${base64url({ alg: 'HS256', typ: 'JWT' })}.${base64url(claims)}.mock-signature`,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: now + 3600,
      refresh_token: randomUUID(),
      user: authUser(),
    }
  }
  const authUser = () => ({
    id: user!.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: user!.email,
    email_confirmed_at: new Date().toISOString(),
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    identities: [],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })

  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Expose-Headers': '*',
  }

  await page.route(`${SUPABASE}/**`, async (route) => {
    const request = route.request()
    const method = request.method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    requests.push(request)
    const url = new URL(request.url())
    const json = (status: number, body: unknown) =>
      route.fulfill({
        status,
        headers: { ...cors, 'Content-Type': 'application/json', 'X-Supabase-Api-Version': '2024-01-01' },
        body: body === undefined ? '' : JSON.stringify(body),
      })

    if (url.pathname === '/auth/v1/signup' && method === 'POST') {
      const { email } = request.postDataJSON() as { email: string }
      user = { id: randomUUID(), email }
      return json(200, session())
    }
    if (url.pathname === '/auth/v1/token' && method === 'POST') return user ? json(200, session()) : json(400, { code: 'invalid_credentials', msg: 'Invalid login credentials' })
    if (url.pathname === '/auth/v1/user') return user ? json(200, authUser()) : json(401, { code: 'no_authorization', msg: 'No user' })
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: cors })
    if (url.pathname === '/auth/v1/settings') return json(200, { external: { email: true, github: false, google: false } })

    const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/)
    if (rpc) {
      rpcCalls.push(rpc[1]!)
      if (rpc[1] === 'replace_my_data') {
        const payload = (request.postDataJSON() as { payload: Record<string, Row[] | Row | null> }).payload
        for (const [table, rows] of Object.entries(payload)) {
          if (table === 'profile') tables.set('profiles', rows ? [{ ...(rows as Row), user_id: user?.id }] : [])
          else tables.set(table, (rows as Row[]).map((r) => ({ ...r, user_id: user?.id })))
        }
        return json(200, null)
      }
      return json(200, 0)
    }

    const table = url.pathname.match(/^\/rest\/v1\/(\w+)$/)?.[1]
    if (!table) return json(404, { message: 'not mocked' })
    const rows = tables.get(table) ?? []
    if (method === 'GET') {
      const offset = Number(url.searchParams.get('offset') ?? 0)
      const limit = Number(url.searchParams.get('limit') ?? rows.length)
      return json(200, rows.slice(offset, offset + limit))
    }
    if (method === 'POST') {
      const keys = (url.searchParams.get('on_conflict') ?? 'id').split(',')
      for (const row of request.postDataJSON() as Row[]) {
        const index = rows.findIndex((r) => keys.every((k) => r[k] === row[k]))
        if (index >= 0) rows[index] = { ...rows[index], ...row }
        else rows.push(row)
      }
      tables.set(table, rows)
      return json(201, undefined)
    }
    if (method === 'DELETE') {
      const ids = (url.searchParams.get('id') ?? '').replace(/^in\.\(|\)$/g, '').split(',')
      tables.set(
        table,
        rows.filter((r) => !ids.includes(String(r.id))),
      )
      return route.fulfill({ status: 204, headers: cors })
    }
    return json(405, { message: 'method not mocked' })
  })

  return { tables, requests, rpcCalls }
}
