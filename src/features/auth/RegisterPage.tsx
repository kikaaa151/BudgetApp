import { CircleAlert } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useData } from '../../data/store'
import { redirectUrl, supabase } from '../../lib/supabase'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/Field'
import { StatusNote } from '../../ui/primitives'
import { authErrorKey, MIN_PASSWORD_LENGTH, validEmail } from './authErrors'
import { AuthLayout, TextLink } from './AuthLayout'
import { EmailSentPanel } from './EmailSent'
import { OAuthButtons } from './OAuthButtons'

interface Errors {
  email?: string
  password?: string
  confirm?: string
  consent?: string
  form?: string
}

export default function RegisterPage() {
  const { t } = useTranslation('auth')
  const { space } = useData()
  const consentId = useId()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [consent, setConsent] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const [oauthBusy, setOauthBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)

  const clear = (key: keyof Errors) => setErrors((x) => ({ ...x, [key]: undefined, form: undefined }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next: Errors = {}
    if (!validEmail(email)) next.email = t('errors.emailInvalid')
    if (password.length < MIN_PASSWORD_LENGTH) next.password = t('errors.passwordShort', { min: MIN_PASSWORD_LENGTH })
    if (!next.password && confirm !== password) next.confirm = t('errors.passwordMismatch')
    if (!consent) next.consent = t('errors.consent')
    setErrors(next)
    if (Object.values(next).some(Boolean) || !supabase) return
    setBusy(true)
    const address = email.trim()
    const { data, error } = await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: redirectUrl() } })
    setBusy(false)
    if (error) {
      const key = authErrorKey(error)
      if (key === 'userExists') setErrors({ email: t('errors.userExists') })
      else if (key === 'weakPassword') setErrors({ password: t('errors.weakPassword', { min: MIN_PASSWORD_LENGTH }) })
      else setErrors({ form: t(`errors.${key}`, { provider: '' }) })
      return
    }
    // Without a session, the project requires e-mail confirmation first.
    if (!data.session) setSentTo(address)
  }

  if (sentTo) {
    return (
      <AuthLayout title={t('register.checkTitle')} back="/login">
        <EmailSentPanel
          email={sentTo}
          resend={async () =>
            supabase ? supabase.auth.resend({ type: 'signup', email: sentTo, options: { emailRedirectTo: redirectUrl() } }) : { error: null }
          }
        />
        <p className="mt-6 text-sm text-muted">{t('register.checkText')}</p>
        <TextLink to="/login">{t('register.toLogin')}</TextLink>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title={t('register.title')} lead={t('register.lead')} back={space ? '/settings' : '/start'}>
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
            clear('email')
          }}
        />
        <TextField
          label={t('fields.newPassword')}
          type="password"
          name="new-password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          hint={t('register.passwordHint', { min: MIN_PASSWORD_LENGTH })}
          value={password}
          error={errors.password}
          onChange={(e) => {
            setPassword(e.target.value)
            clear('password')
          }}
        />
        <TextField
          label={t('fields.confirmPassword')}
          type="password"
          name="confirm-password"
          autoComplete="new-password"
          value={confirm}
          error={errors.confirm}
          onChange={(e) => {
            setConfirm(e.target.value)
            clear('confirm')
          }}
        />
        <div className="grid gap-1">
          <div className="flex items-start gap-3">
            <input
              id={consentId}
              type="checkbox"
              checked={consent}
              aria-invalid={errors.consent ? true : undefined}
              aria-describedby={errors.consent ? `${consentId}-error` : undefined}
              onChange={(e) => {
                setConsent(e.target.checked)
                clear('consent')
              }}
              className="mt-3 size-5 shrink-0 accent-[var(--c-accent)]"
            />
            <label htmlFor={consentId} className="py-3 text-sm">
              <Trans
                t={t}
                i18nKey="register.consent"
                components={{ privacy: <Link to="/privacy" className="font-medium text-accent underline underline-offset-4" /> }}
              />
            </label>
          </div>
          {errors.consent ? (
            <p id={`${consentId}-error`} role="alert" className="flex items-start gap-1.5 text-sm text-danger">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{errors.consent}</span>
            </p>
          ) : null}
        </div>
        <p className="text-sm text-muted">{t('register.emailNote')}</p>
        {errors.form ? (
          <div role="alert">
            <StatusNote tone="danger">{errors.form}</StatusNote>
          </div>
        ) : null}
        <Button type="submit" variant="primary" block loading={busy} disabled={oauthBusy}>
          {t('register.submit')}
        </Button>
      </form>

      <div className="mt-8 border-t border-line pt-6">
        <OAuthButtons
          intro={t('register.or')}
          labels={{ github: t('register.github'), google: t('register.google') }}
          disabled={busy}
          onStart={() => setErrors({})}
          onBusyChange={setOauthBusy}
        >
          <p className="text-sm text-muted">
            <Trans
              t={t}
              i18nKey="register.oauthConsent"
              components={{
                privacy: <Link to="/privacy" className="inline-flex min-h-11 items-center font-medium text-accent underline underline-offset-4" />,
              }}
            />
          </p>
        </OAuthButtons>
      </div>
      <p className="mt-6 flex flex-wrap items-center gap-x-2 text-sm text-muted">
        {t('register.haveAccount')}
        <TextLink to="/login">{t('register.toLogin')}</TextLink>
      </p>
    </AuthLayout>
  )
}
