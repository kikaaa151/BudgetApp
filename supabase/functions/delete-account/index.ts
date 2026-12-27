import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function envKey(jsonVar: string, legacyVar: string): string | undefined {
  try {
    const keys = JSON.parse(Deno.env.get(jsonVar) ?? '{}') as Record<string, string>
    return keys.default ?? Deno.env.get(legacyVar)
  } catch {
    return Deno.env.get(legacyVar)
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const token = req.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return json({ error: 'Missing bearer token' }, 401)

  const url = Deno.env.get('SUPABASE_URL')
  const publishableKey = envKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY')
  const secretKey = envKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !publishableKey || !secretKey) return json({ error: 'Server misconfigured' }, 500)

  const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } }

  const userClient = createClient(url, publishableKey, clientOptions)
  const { data, error: userError } = await userClient.auth.getUser(token)
  if (userError || !data.user) return json({ error: 'Invalid token' }, 401)

  const adminClient = createClient(url, secretKey, clientOptions)
  const { error } = await adminClient.auth.admin.deleteUser(data.user.id)
  if (error) return json({ error: error.message }, 500)

  return json({ deleted: true })
})
