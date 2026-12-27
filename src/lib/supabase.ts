import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const isCloudConfigured = Boolean(url && publishableKey)

function readRedirect() {
  if (typeof window === 'undefined') return { recovery: false, callback: false, errorCode: null as string | null }
  const query = new URLSearchParams(window.location.search)
  // Errors from the auth server can come in the query (PKCE) or in the fragment (old links).
  const fragment = window.location.hash.startsWith('#/') ? new URLSearchParams() : new URLSearchParams(window.location.hash.slice(1))
  const errorCode = query.get('error_code') ?? fragment.get('error_code') ?? query.get('error') ?? fragment.get('error')
  return {
    recovery: query.get('flow') === 'recovery',
    callback: query.has('code') || errorCode !== null,
    errorCode,
  }
}

/** Read before the Supabase client removes `?code=` from the URL. */
export const initialRedirect = readRedirect()

export const supabase: SupabaseClient | null = isCloudConfigured
  ? createClient(url!, publishableKey!, {
      auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
    })
  : null

/** Where OAuth and e-mail links return to: the app root (HashRouter), optionally with a flow flag. */
export function redirectUrl(flow?: 'recovery'): string {
  const base = `${window.location.origin}${import.meta.env.BASE_URL}`
  return flow ? `${base}?flow=${flow}` : base
}

/** Drops auth query parameters and fragments, leaving `BASE_URL#route`. */
export function cleanAuthUrl(route: string): void {
  window.history.replaceState(null, '', `${import.meta.env.BASE_URL}#${route}`)
}

export interface ProviderSettings {
  github: boolean
  google: boolean
}

/** Which OAuth providers are enabled on the project (public endpoint, only the publishable key is sent). */
export async function providerSettings(): Promise<ProviderSettings | null> {
  if (!url || !publishableKey) return null
  try {
    const response = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: publishableKey } })
    if (!response.ok) return null
    const body = (await response.json()) as { external?: Partial<ProviderSettings> }
    return { github: Boolean(body.external?.github), google: Boolean(body.external?.google) }
  } catch {
    return null
  }
}
