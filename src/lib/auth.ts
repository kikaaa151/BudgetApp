import { createContext, useContext } from 'react'

export interface AuthUser {
  id: string
  email: string | null
}

export interface AuthState {
  /** False until the stored session (or the `?code=` exchange) has been resolved. */
  ready: boolean
  user: AuthUser | null
  /** The user arrived from a password reset link and should set a new password. */
  recovery: boolean
  /** Error code from an auth redirect (e.g. an expired e-mail link). */
  redirectError: string | null
  endRecovery(): void
  clearRedirectError(): void
}

export const AuthContext = createContext<AuthState>({
  ready: true,
  user: null,
  recovery: false,
  redirectError: null,
  endRecovery: () => undefined,
  clearRedirectError: () => undefined,
})

export function useAuth(): AuthState {
  return useContext(AuthContext)
}
