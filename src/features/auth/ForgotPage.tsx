import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { redirectUrl, supabase } from '../../lib/supabase'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/Field'
import { StatusNote } from '../../ui/primitives'
import { authErrorKey, validEmail } from './authErrors'
import { AuthLayout, TextLink } from './AuthLayout'
import { EmailSentPanel } from './EmailSent'

export default function ForgotPage() {
  const { t } = useTranslation('auth')
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  const sendLink = async (address: string) =>
    supabase ? supabase.auth.resetPasswordForEmail(address, { redirectTo: redirectUrl('recovery') }) : { error: null }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!validEmail(email)) return setFieldError(t('errors.emailInvalid'))
    if (!supabase) return
    setBusy(true)
    const { error } = await sendLink(email.trim())
    setBusy(false)
    if (error) setFormError(t(`errors.${authErrorKey(error)}`, { provider: '' }))
    else setSent(true)
  }

  if (sent) {
    return (
      <AuthLayout title={t('forgot.sentTitle')} back="/login">
        <EmailSentPanel email={email.trim()} resend={() => sendLink(email.trim())} />
        <p className="mt-6 text-sm text-muted">{t('forgot.sentText')}</p>
        <TextLink to="/login">{t('register.toLogin')}</TextLink>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title={t('forgot.title')} lead={t('forgot.lead')} back="/login">
      <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-4">
        <TextField
          label={t('fields.email')}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          spellCheck={false}
          value={email}
          error={fieldError}
          onChange={(e) => {
            setEmail(e.target.value)
            setFieldError(null)
          }}
        />
        {formError ? (
          <div role="alert">
            <StatusNote tone="danger">{formError}</StatusNote>
          </div>
        ) : null}
        <Button type="submit" variant="primary" block loading={busy}>
          {t('forgot.submit')}
        </Button>
      </form>
    </AuthLayout>
  )
}
