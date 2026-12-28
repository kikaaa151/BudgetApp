export type AuthErrorKey =
  | 'invalidCredentials'
  | 'emailNotConfirmed'
  | 'userExists'
  | 'weakPassword'
  | 'samePassword'
  | 'emailRateLimit'
  | 'requestRateLimit'
  | 'providerDisabled'
  | 'signupDisabled'
  | 'linkExpired'
  | 'network'
  | 'unknown'

const BY_CODE: Record<string, AuthErrorKey> = {
  invalid_credentials: 'invalidCredentials',
  email_not_confirmed: 'emailNotConfirmed',
  user_already_exists: 'userExists',
  email_exists: 'userExists',
  weak_password: 'weakPassword',
  same_password: 'samePassword',
  over_email_send_rate_limit: 'emailRateLimit',
  over_request_rate_limit: 'requestRateLimit',
  provider_disabled: 'providerDisabled',
  email_provider_disabled: 'providerDisabled',
  oauth_provider_not_supported: 'providerDisabled',
  signup_disabled: 'signupDisabled',
  otp_expired: 'linkExpired',
  flow_state_expired: 'linkExpired',
  flow_state_not_found: 'linkExpired',
  bad_code_verifier: 'linkExpired',
  access_denied: 'linkExpired',
}

/** Maps a Supabase auth error (or a redirect error code) to a translation key in `auth:errors`. */
export function authErrorKey(error: unknown): AuthErrorKey {
  if (typeof error === 'string') return BY_CODE[error] ?? 'unknown'
  if (!error || typeof error !== 'object') return 'unknown'
  const { code, name, status, message } = error as { code?: unknown; name?: unknown; status?: unknown; message?: unknown }
  if (typeof code === 'string' && BY_CODE[code]) return BY_CODE[code]
  if (name === 'AuthWeakPasswordError') return 'weakPassword'
  if (name === 'AuthRetryableFetchError' || error instanceof TypeError || status === 0) return 'network'
  if (typeof message === 'string' && /provider is not enabled|unsupported provider/i.test(message)) return 'providerDisabled'
  if (status === 429) return 'requestRateLimit'
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'network'
  return 'unknown'
}

export const MIN_PASSWORD_LENGTH = 8

export function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}
