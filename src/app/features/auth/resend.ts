import { authErrorKey } from './authErrors'

export const RESEND_COOLDOWN_SECONDS = 60

/** Whole seconds until another e-mail may be requested; 0 when allowed (or nothing was sent yet). */
export function cooldownLeft(sentAt: number | null, now: number, cooldownSeconds = RESEND_COOLDOWN_SECONDS): number {
  if (sentAt === null) return 0
  const left = Math.ceil((sentAt + cooldownSeconds * 1000 - now) / 1000)
  return Math.min(cooldownSeconds, Math.max(0, left))
}

export type ResendOutcome = 'sent' | 'rateLimited' | 'failed'

/** Maps the result of `auth.resend` / `resetPasswordForEmail` to what the user should see. */
export function resendOutcome(error: unknown): ResendOutcome {
  if (!error) return 'sent'
  return authErrorKey(error) === 'emailRateLimit' ? 'rateLimited' : 'failed'
}
