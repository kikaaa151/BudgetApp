import { describe, expect, it } from 'vitest'
import { cooldownLeft, RESEND_COOLDOWN_SECONDS, resendOutcome } from './resend'

describe('cooldownLeft', () => {
  const sentAt = 1_000_000

  it('allows sending when nothing was sent yet', () => {
    expect(cooldownLeft(null, sentAt)).toBe(0)
  })

  it('counts down whole seconds from 60 right after sending', () => {
    expect(cooldownLeft(sentAt, sentAt)).toBe(RESEND_COOLDOWN_SECONDS)
    expect(cooldownLeft(sentAt, sentAt + 1)).toBe(60)
    expect(cooldownLeft(sentAt, sentAt + 1000)).toBe(59)
    expect(cooldownLeft(sentAt, sentAt + 59_001)).toBe(1)
  })

  it('reaches 0 exactly at the end and stays there', () => {
    expect(cooldownLeft(sentAt, sentAt + 60_000)).toBe(0)
    expect(cooldownLeft(sentAt, sentAt + 3_600_000)).toBe(0)
  })

  it('never exceeds the cooldown when the clock goes backwards', () => {
    expect(cooldownLeft(sentAt, sentAt - 30_000)).toBe(60)
  })

  it('supports a custom cooldown', () => {
    expect(cooldownLeft(sentAt, sentAt + 2_500, 10)).toBe(8)
  })
})

describe('resendOutcome', () => {
  it('is sent without an error', () => {
    expect(resendOutcome(null)).toBe('sent')
  })

  it('recognises the e-mail rate limit', () => {
    expect(resendOutcome({ code: 'over_email_send_rate_limit', status: 429 })).toBe('rateLimited')
  })

  it('treats other errors as a failure', () => {
    expect(resendOutcome({ code: 'over_request_rate_limit', status: 429 })).toBe('failed')
    expect(resendOutcome({ code: 'unexpected_failure', status: 500 })).toBe('failed')
  })
})
