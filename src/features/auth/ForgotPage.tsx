import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { redirectUrl, supabase } from '../../lib/supabase'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/Field'
import { StatusNote } from '../../ui/primitives'
import { authErrorKey, validEmail } from './authErrors'
import { AuthLayout, TextLink } from './AuthLayout'

export default function ForgotPage() {
  const { t } = useTranslation('auth')
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!validEmail(email)) return setFieldError(t('errors.emailInvalid'))
    if (!supabase) return
    setBusy(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectUrl('recovery') })
    setBusy(false)
    if (error) setFormError(t(`errors.${authErrorKey(error)}`, { provider: '' }))
    else setSent(true)
  }

  if (sent) {
    return (
      <AuthLayout title={t('forgot.sentTitle')} back="/login">
        <div role="status" className="grid gap-3">
          <p>{t('forgot.sentText', { email: email.trim() })}</p>
          <p className="text-sm text-muted">{t('register.checkSpam')}</p>
        </div>
        <div className="mt-6">
          <TextLink to="/login">{t('register.toLogin')}</TextLink>
        </div>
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
