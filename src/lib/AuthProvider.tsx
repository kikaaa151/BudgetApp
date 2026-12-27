import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AuthContext, type AuthState, type AuthUser } from './auth'
import { initialRedirect, supabase } from './supabase'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!supabase)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [recovery, setRecovery] = useState(initialRedirect.recovery)
  const [redirectError, setRedirectError] = useState(initialRedirect.errorCode)

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const next = session?.user ? { id: session.user.id, email: session.user.email ?? null } : null
      setUser((prev) => (prev?.id === next?.id && prev?.email === next?.email ? prev : next))
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'SIGNED_OUT') setRecovery(false)
      if (event === 'INITIAL_SESSION') setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      ready,
      user,
      recovery,
      redirectError,
      endRecovery: () => setRecovery(false),
      clearRedirectError: () => setRedirectError(null),
    }),
    [ready, user, recovery, redirectError],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
