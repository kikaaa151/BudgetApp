import { createClient } from 'npm:@supabase/supabase-js@2'

const allowedOrigins = new Set(['https://kikaaa151.github.io', 'http://localhost:5173', 'http://127.0.0.1:5173'])

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin')
  return {
    'Access-Control-Allow-Origin': origin && allowedOrigins.has(origin) ? origin : 'https://kikaaa151.github.io',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

function json(req: Request, body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), ...extra, 'Content-Type': 'application/json' },
  })
}

// New API keys are injected as JSON dicts (SUPABASE_PUBLISHABLE_KEYS / SUPABASE_SECRET_KEYS) keyed by name;
// fall back to the legacy single-key variables.
function envKey(jsonVar: string, legacyVar: string): string | undefined {
  try {
    const keys = JSON.parse(Deno.env.get(jsonVar) ?? '{}') as Record<string, string>
    return keys.default || Deno.env.get(legacyVar) || undefined
  } catch {
    return Deno.env.get(legacyVar) || undefined
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(req) })
  if (req.method !== 'POST') return json(req, { error: 'Method not allowed' }, 405, { Allow: 'POST, OPTIONS' })

  try {
    const token = req.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
    if (!token) return json(req, { error: 'Missing bearer token' }, 401)

    const url = Deno.env.get('SUPABASE_URL')
    const publishableKey = envKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')
    const secretKey = envKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
    if (!url || !publishableKey || !secretKey) return json(req, { error: 'Server misconfigured' }, 500)

    const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } }

    const userClient = createClient(url, publishableKey, clientOptions)
    const { data, error: userError } = await userClient.auth.getUser(token)
    if (userError || !data.user) return json(req, { error: 'Invalid token' }, 401)

    const adminClient = createClient(url, secretKey, clientOptions)
    const { error } = await adminClient.auth.admin.deleteUser(data.user.id)
    if (error) return json(req, { error: error.message }, 500)

    return json(req, { deleted: true })
  } catch (e) {
    return json(req, { error: e instanceof Error ? e.message : 'Unexpected error' }, 500)
  }
})
