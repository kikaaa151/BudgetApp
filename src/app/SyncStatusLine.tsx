import { CloudCheck, CloudOff, CloudUpload, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useData } from '../data/store'
import { Button } from '../ui/Button'

/** Calm one-line sync state for the cloud space. */
export function SyncStatusLine({ className = '' }: { className?: string }) {
  const { t } = useTranslation()
  const { space, sync, syncNow } = useData()
  if (space !== 'cloud') return null
  const { status, pending, rejected } = sync

  const view =
    status === 'offline'
      ? { Icon: CloudOff, text: pending ? t('sync.offlinePending', { count: pending }) : t('sync.offline'), tone: 'text-muted' }
      : status === 'error'
        ? { Icon: TriangleAlert, text: rejected ? t('sync.rejected', { count: rejected }) : t('sync.error'), tone: 'text-danger' }
        : status === 'syncing' || pending > 0
          ? { Icon: CloudUpload, text: t('sync.syncing'), tone: 'text-muted' }
          : { Icon: CloudCheck, text: t('sync.synced'), tone: 'text-muted' }

  return (
    <div role="status" aria-live="polite" className={`flex flex-wrap items-center gap-x-3 text-sm ${view.tone} ${className}`}>
      <span className="inline-flex items-center gap-1.5 py-1">
        <view.Icon className="size-4 shrink-0" aria-hidden />
        {view.text}
      </span>
      {status === 'error' ? (
        <Button variant="link" onClick={() => void syncNow()}>
          {t('actions.retry')}
        </Button>
      ) : null}
    </div>
  )
}
