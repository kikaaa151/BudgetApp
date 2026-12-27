import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../data/store'
import { SyncError } from '../../data/supabaseRepository'
import { Button } from '../../ui/Button'
import { StatusNote } from '../../ui/primitives'
import { AuthLayout } from './AuthLayout'

/** Shown once after sign-in when this device has local data. */
export default function MoveLocalDataPage() {
  const { t } = useTranslation('auth')
  const { migration, resolveMigration } = useData()
  const [busy, setBusy] = useState<'upload' | 'keep' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const upload = migration === 'upload'

  const choose = async (choice: 'upload' | 'keep') => {
    setBusy(choice)
    setError(null)
    try {
      await resolveMigration(choice)
    } catch (e) {
      setError(e instanceof SyncError && e.kind === 'offline' ? t('move.offline') : t('move.failed'))
      setBusy(null)
    }
  }

  return (
    <AuthLayout title={upload ? t('move.uploadTitle') : t('move.keepTitle')} lead={upload ? t('move.uploadLead') : t('move.keepLead')}>
      <p className="text-sm text-muted">{t('move.localStays')}</p>
      {!upload ? (
        <StatusNote tone="warning" className="mt-4">
          {t('move.replaceWarning')}
        </StatusNote>
      ) : null}
      {error ? (
        <div role="alert" className="mt-4">
          <StatusNote tone="danger">{error}</StatusNote>
        </div>
      ) : null}
      <div className="mt-8 grid gap-2">
        {upload ? (
          <>
            <Button variant="primary" block loading={busy === 'upload'} disabled={busy !== null} onClick={() => void choose('upload')}>
              {t('move.upload')}
            </Button>
            <Button block loading={busy === 'keep'} disabled={busy !== null} onClick={() => void choose('keep')}>
              {t('move.startEmpty')}
            </Button>
          </>
        ) : (
          <>
            <Button variant="primary" block loading={busy === 'keep'} disabled={busy !== null} onClick={() => void choose('keep')}>
              {t('move.keep')}
            </Button>
            <Button variant="danger" block loading={busy === 'upload'} disabled={busy !== null} onClick={() => void choose('upload')}>
              {t('move.replace')}
            </Button>
          </>
        )}
      </div>
    </AuthLayout>
  )
}
