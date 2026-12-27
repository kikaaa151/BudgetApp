import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../lib/auth'
import { providerSettings, redirectUrl, supabase } from '../../lib/supabase'
import { Button } from '../../ui/Button'
import { StatusNote } from '../../ui/primitives'
import { authErrorKey } from './authErrors'
import { GitHubLogo, GoogleLogo } from './ProviderLogos'

export type Provider = 'github' | 'google'
const PROVIDER_NAMES: Record<Provider, string> = { github: 'GitHub', google: 'Google' }

interface OAuthButtonsProps {
  /** Text above the buttons, e.g. "Or continue with another account:". */
  intro: string
  labels: Record<Provider, string>
  /** Disable the buttons while another action on the page runs. */
  disabled?: boolean
  onStart?: () => void
  onBusyChange?: (busy: boolean) => void
  children?: ReactNode
}

/**
 * Sign-in and sign-up with GitHub / Google are the same Supabase call: the account
 * is created on the first OAuth sign-in.
 */
export function OAuthButtons({ intro, labels, disabled = false, onStart, onBusyChange, children }: OAuthButtonsProps) {
  const { t } = useTranslation('auth')
  const { clearRedirectError } = useAuth()
  const [busy, setBusyState] = useState<Provider | null>(null)
  const [error, setError] = useState<string | null>(null)

  const setBusy = (next: Provider | null) => {
    setBusyState(next)
    onBusyChange?.(next !== null)
  }

  const start = async (provider: Provider) => {
    clearRedirectError()
    onStart?.()
    setError(null)
    if (!supabase) return
    setBusy(provider)
    const settings = await providerSettings()
    if (settings && !settings[provider]) {
      setBusy(null)
      setError(t('errors.providerDisabled', { provider: PROVIDER_NAMES[provider] }))
      return
    }
    const { error: oauthError } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: redirectUrl() } })
    if (oauthError) {
      setBusy(null)
      setError(t(`errors.${authErrorKey(oauthError)}`, { provider: PROVIDER_NAMES[provider] }))
    }
  }

  const off = disabled || busy !== null
  return (
    <div className="grid gap-2">
      <p className="text-sm text-muted">{intro}</p>
      <Button block loading={busy === 'github'} disabled={off} onClick={() => void start('github')}>
        {busy === 'github' ? null : <GitHubLogo />}
        {labels.github}
      </Button>
      <Button block loading={busy === 'google'} disabled={off} onClick={() => void start('google')}>
        {busy === 'google' ? null : <GoogleLogo />}
        {labels.google}
      </Button>
      {children}
      {error ? (
        <div role="alert">
          <StatusNote tone="danger">{error}</StatusNote>
        </div>
      ) : null}
    </div>
  )
}
