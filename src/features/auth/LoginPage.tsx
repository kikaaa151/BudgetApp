import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../data/store'
import { useAuth } from '../../lib/auth'
import { providerSettings, redirectUrl, supabase } from '../../lib/supabase'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/Field'
import { StatusNote } from '../../ui/primitives'
import { authErrorKey, validEmail } from './authErrors'
import { AuthLayout, TextLink } from './AuthLayout'
import { ResendButton } from './EmailSent'
import { GitHubLogo, GoogleLogo } from './ProviderLogos'

type Provider = 'github' | 'google'
const PROVIDER_NAMES: Record<Provider, string> = { github: 'GitHub', google: 'Google' }

interface Errors {
  email?: string
  password?: string
  form?: string
  oauth?: string
}

export default function LoginPage() {
  const { t } = useTranslation('auth')
  const { space } = useData()
  const { redirectError, clearRedirectError } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState<'password' | Provider | null>(null)
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    clearRedirectError()
    const next: Errors = {}
    if (!validEmail(email)) next.email = t('errors.emailInvalid')
    if (!password) next.password = t('errors.passwordRequired')
    setErrors(next)
    setUnconfirmed(null)
    if (next.email || next.password || !supabase) return
    setBusy('password')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(null)
    if (!error) return
    const key = authErrorKey(error)
    if (key === 'invalidCredentials') setErrors({ password: t('errors.invalidCredentials') })
    else if (key === 'emailNotConfirmed') {
      setErrors({ email: t('errors.emailNotConfirmed') })
      setUnconfirmed(email.trim())
    }
    else setErrors({ form: t(`errors.${key}`) })
  }

  const oauth = async (provider: Provider) => {
    clearRedirectError()
    setErrors({})
    if (!supabase) return
    setBusy(provider)
    const settings = await providerSettings()
    if (settings && !settings[provider]) {
      setBusy(null)
      setErrors({ oauth: t('errors.providerDisabled', { provider: PROVIDER_NAMES[provider] }) })
      return
    }
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: redirectUrl() } })
    if (error) {
      setBusy(null)
      const key = authErrorKey(error)
      setErrors({ oauth: t(`errors.${key}`, { provider: PROVIDER_NAMES[provider] }) })
    }
  }

  return (
    <AuthLayout title={t('login.title')} lead={t('login.lead')} back={space ? '/settings' : '/start'}>
      {redirectError ? (
        <div role="alert" className="mb-6">
          <StatusNote tone="danger">{t(`errors.${authErrorKey(redirectError)}`, { provider: '' })}</StatusNote>
        </div>
      ) : null}
      <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-4">
        <TextField
          label={t('fields.email')}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          spellCheck={false}
          value={email}
          error={errors.email}
          onChange={(e) => {
            setEmail(e.target.value)
            setUnconfirmed(null)
            setErrors((x) => ({ ...x, email: undefined }))
          }}
        />
        <div>
          <TextField
            label={t('fields.password')}
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            error={errors.password}
            onChange={(e) => {
              setPassword(e.target.value)
              setErrors((x) => ({ ...x, password: undefined }))
            }}
          />
          <TextLink to="/forgot">{t('login.forgot')}</TextLink>
        </div>
        {unconfirmed ? (
          <ResendButton
            key={unconfirmed}
            label={t('login.resendConfirm')}
            send={async () =>
              supabase ? supabase.auth.resend({ type: 'signup', email: unconfirmed, options: { emailRedirectTo: redirectUrl() } }) : { error: null }
            }
          />
        ) : null}
        {errors.form ? (
          <div role="alert">
            <StatusNote tone="danger">{errors.form}</StatusNote>
          </div>
        ) : null}
        <Button type="submit" variant="primary" block loading={busy === 'password'} disabled={busy !== null}>
          {t('login.submit')}
        </Button>
      </form>

      <div className="mt-8 grid gap-2 border-t border-line pt-6">
        <p className="text-sm text-muted">{t('login.or')}</p>
        <Button block loading={busy === 'github'} disabled={busy !== null} onClick={() => void oauth('github')}>
          {busy === 'github' ? null : <GitHubLogo />}
          {t('login.github')}
        </Button>
        <Button block loading={busy === 'google'} disabled={busy !== null} onClick={() => void oauth('google')}>
          {busy === 'google' ? null : <GoogleLogo />}
          {t('login.google')}
        </Button>
        {errors.oauth ? (
          <div role="alert">
            <StatusNote tone="danger">{errors.oauth}</StatusNote>
          </div>
        ) : null}
      </div>

      <p className="mt-6 flex flex-wrap items-center gap-x-2 text-sm text-muted">
        {t('login.noAccount')}
        <TextLink to="/register">{t('login.register')}</TextLink>
      </p>
    </AuthLayout>
  )
}
