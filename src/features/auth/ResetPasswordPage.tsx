import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useAuth } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/Field'
import { StatusNote } from '../../ui/primitives'
import { authErrorKey, MIN_PASSWORD_LENGTH } from './authErrors'
import { AuthLayout, TextLink } from './AuthLayout'

export default function ResetPasswordPage() {
  const { t } = useTranslation('auth')
  const { user, endRecovery } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirm?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)

  if (!user) {
    return (
      <AuthLayout title={t('reset.title')} back="/login">
        <div role="alert">
          <StatusNote tone="danger">{t('reset.noSession')}</StatusNote>
        </div>
        <div className="mt-4">
          <TextLink to="/forgot">{t('reset.requestNew')}</TextLink>
        </div>
      </AuthLayout>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next: typeof errors = {}
    if (password.length < MIN_PASSWORD_LENGTH) next.password = t('errors.passwordShort', { min: MIN_PASSWORD_LENGTH })
    else if (confirm !== password) next.confirm = t('errors.passwordMismatch')
    setErrors(next)
    if (next.password || next.confirm || !supabase) return
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) {
      const key = authErrorKey(error)
      if (key === 'weakPassword' || key === 'samePassword') setErrors({ password: t(`errors.${key}`, { min: MIN_PASSWORD_LENGTH }) })
      else setErrors({ form: t(`errors.${key}`, { provider: '' }) })
      return
    }
    endRecovery()
    navigate('/dashboard', { replace: true })
  }

  return (
    <AuthLayout title={t('reset.title')} lead={t('reset.lead', { email: user.email ?? '' })}>
      <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-4">
        <input type="email" name="email" autoComplete="username" value={user.email ?? ''} readOnly hidden />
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
            setErrors({})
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
            setErrors({})
          }}
        />
        {errors.form ? (
          <div role="alert">
            <StatusNote tone="danger">{errors.form}</StatusNote>
          </div>
        ) : null}
        <Button type="submit" variant="primary" block loading={busy}>
          {t('reset.submit')}
        </Button>
      </form>
    </AuthLayout>
  )
}
