import { Injectable, signal } from '@angular/core'
import { initialRedirect, supabase } from '../../lib/supabase'

export interface AuthUser {
  id: string
  email: string | null
}

const sameUser = (a: AuthUser | null, b: AuthUser | null) => a?.id === b?.id && a?.email === b?.email

@Injectable({ providedIn: 'root' })
export class AuthService {
  /** False until the stored session (or the `?code=` exchange) has been resolved. */
  readonly ready = signal(!supabase)
  readonly user = signal<AuthUser | null>(null, { equal: sameUser })
  /** The user arrived from a password reset link and should set a new password. */
  readonly recovery = signal(initialRedirect.recovery)
  /** Error code from an auth redirect (e.g. an expired e-mail link). */
  readonly redirectError = signal<string | null>(initialRedirect.errorCode)

  constructor() {
    supabase?.auth.onAuthStateChange((event, session) => {
      this.user.set(session?.user ? { id: session.user.id, email: session.user.email ?? null } : null)
      if (event === 'PASSWORD_RECOVERY') this.recovery.set(true)
      if (event === 'SIGNED_OUT') this.recovery.set(false)
      if (event === 'INITIAL_SESSION') this.ready.set(true)
    })
  }

  endRecovery(): void {
    this.recovery.set(false)
  }

  clearRedirectError(): void {
    this.redirectError.set(null)
  }
}
