import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button'
import { Panel } from '../../ui/layout'
import { StatusNote } from '../../ui/primitives'
import { authErrorKey } from './authErrors'
import { cooldownLeft, resendOutcome, type ResendOutcome } from './resend'

interface ResendButtonProps {
  label: string
  send: () => Promise<{ error: unknown }>
  /** Start in the cooldown, e.g. right after the first e-mail went out. */
  startCooling?: boolean
  className?: string
}

/** Secondary "send again" button with a 60 s cooldown and a clear message for the e-mail rate limit. */
export function ResendButton({ label, send, startCooling = false, className = '' }: ResendButtonProps) {
  const { t } = useTranslation('auth')
  const [sentAt, setSentAt] = useState<number | null>(() => (startCooling ? Date.now() : null))
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ outcome: ResendOutcome; text: string } | null>(null)
  const left = cooldownLeft(sentAt, now)
  const cooling = left > 0

  useEffect(() => {
    if (!cooling) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [cooling])

  const click = async () => {
    setBusy(true)
    setResult(null)
    let error: unknown
    try {
      error = (await send()).error
    } catch (e) {
      error = e
    }
    setBusy(false)
    const outcome = resendOutcome(error)
    if (outcome === 'sent') {
      const at = Date.now()
      setSentAt(at)
      setNow(at)
    }
    setResult({
      outcome,
      text: outcome === 'sent' ? t('sent.resent') : outcome === 'rateLimited' ? t('errors.emailRateLimit') : t(`errors.${authErrorKey(error)}`, { provider: '' }),
    })
  }

  const blocked = result?.outcome === 'rateLimited'
  return (
    <div className={`grid gap-2 ${className}`}>
      <Button className="justify-self-start" loading={busy} disabled={cooling || blocked} onClick={() => void click()}>
        {cooling ? t('sent.wait', { label, seconds: left }) : label}
      </Button>
      <div aria-live="polite">
        {result ? (
          <StatusNote tone={result.outcome === 'sent' ? 'ok' : result.outcome === 'rateLimited' ? 'warning' : 'danger'}>{result.text}</StatusNote>
        ) : null}
      </div>
    </div>
  )
}

/** Shown after an e-mail went out (sign-up confirmation, password reset). */
export function EmailSentPanel({ email, resend }: { email: string; resend: () => Promise<{ error: unknown }> }) {
  const { t } = useTranslation('auth')
  return (
    <Panel className="p-4">
      <div role="status">
        <p className="font-medium break-words">{t('sent.title', { email })}</p>
        <p className="mt-1 text-sm text-muted">{t('sent.delay')}</p>
      </div>
      <ResendButton className="mt-4" label={t('sent.resend')} send={resend} startCooling />
    </Panel>
  )
}
