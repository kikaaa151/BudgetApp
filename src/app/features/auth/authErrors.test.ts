import { describe, expect, it } from 'vitest'
import { authErrorKey } from './authErrors'

describe('authErrorKey', () => {
  it('maps Supabase error codes to messages', () => {
    expect(authErrorKey({ code: 'invalid_credentials', status: 400 })).toBe('invalidCredentials')
    expect(authErrorKey({ code: 'email_exists', status: 422 })).toBe('userExists')
    expect(authErrorKey({ code: 'over_email_send_rate_limit', status: 429 })).toBe('emailRateLimit')
    expect(authErrorKey({ name: 'AuthWeakPasswordError', status: 422 })).toBe('weakPassword')
    expect(authErrorKey('otp_expired')).toBe('linkExpired')
  })

  it('recognises network failures and disabled providers', () => {
    expect(authErrorKey({ name: 'AuthRetryableFetchError', status: 0 })).toBe('network')
    expect(authErrorKey(new TypeError('Failed to fetch'))).toBe('network')
    expect(authErrorKey({ status: 400, message: 'Unsupported provider: provider is not enabled' })).toBe('providerDisabled')
    expect(authErrorKey({ status: 400, message: 'something else' })).toBe('unknown')
  })
})
