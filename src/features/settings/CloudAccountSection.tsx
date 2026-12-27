import { LogOut, RefreshCw } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { SyncStatusLine } from '../../app/SyncStatusLine'
import { useData } from '../../data/store'
import { PendingChangesError } from '../../data/sync'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { TextField } from '../../ui/Field'
import { Section, StatusNote } from '../../ui/primitives'

export function CloudAccountSection() {
  const { t } = useTranslation('settings')
  const { t: tc } = useTranslation()
  const { user, sync, syncNow, signOut, deleteAccount } = useData()
  const [signingOut, setSigningOut] = useState(false)
  const [unsent, setUnsent] = useState<number | null>(null)
  const [signOutFailed, setSignOutFailed] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [word, setWord] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteFailed, setDeleteFailed] = useState(false)

  const leave = async (force = false) => {
    setSigningOut(true)
    setSignOutFailed(false)
    try {
      await signOut({ force })
    } catch (e) {
      if (e instanceof PendingChangesError) setUnsent(e.pending)
      else setSignOutFailed(true)
      setSigningOut(false)
    }
  }

  const closeDelete = () => {
    if (deleting) return
    setDeleteOpen(false)
    setWord('')
    setFieldError(null)
    setDeleteFailed(false)
  }

  const submitDelete = async (e: FormEvent) => {
    e.preventDefault()
    if (word.trim() !== t('account.confirmWord')) {
      setFieldError(t('account.confirmError'))
      return
    }
    setDeleting(true)
    setDeleteFailed(false)
    try {
      await deleteAccount()
    } catch {
      setDeleteFailed(true)
      setDeleting(false)
    }
  }

  return (
    <Section title={t('cloud.title')}>
      <dl className="grid gap-1 text-sm">
        <dt className="text-muted">{t('cloud.signedInAs')}</dt>
        <dd className="font-medium break-all">{user?.email ?? '—'}</dd>
      </dl>
      <p className="mt-3 text-sm text-muted">{t('cloud.syncText')}</p>
      <SyncStatusLine className="mt-2" />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button icon={RefreshCw} loading={sync.status === 'syncing'} onClick={() => void syncNow()}>
          {t('cloud.syncNow')}
        </Button>
        <Button icon={LogOut} loading={signingOut} onClick={() => void leave()}>
          {t('cloud.signOut')}
        </Button>
      </div>
      {signOutFailed ? (
        <StatusNote tone="danger" className="mt-2">
          {t('cloud.signOutError')}
        </StatusNote>
      ) : null}

      <h3 className="mt-6 text-sm font-semibold">{t('cloud.deleteTitle')}</h3>
      <p className="mt-1 text-sm text-muted">{t('cloud.deleteText')}</p>
      <Button variant="danger" className="mt-3" onClick={() => setDeleteOpen(true)}>
        {t('cloud.delete')}
      </Button>

      <Dialog open={unsent !== null} title={t('cloud.unsentTitle')} onClose={() => !signingOut && setUnsent(null)}>
        <p className="text-sm">{t('cloud.unsentText', { count: unsent ?? 0 })}</p>
        <div className="mt-6 grid grid-cols-[auto_1fr] gap-2">
          <Button onClick={() => setUnsent(null)} disabled={signingOut}>
            {tc('actions.cancel')}
          </Button>
          <Button variant="danger" loading={signingOut} onClick={() => void leave(true)}>
            {t('cloud.signOutAnyway')}
          </Button>
        </div>
      </Dialog>

      <Dialog open={deleteOpen} title={t('cloud.deleteConfirmTitle')} onClose={closeDelete}>
        <form onSubmit={(e) => void submitDelete(e)} noValidate>
          <p className="text-sm">{t('cloud.deleteConfirmText')}</p>
          <TextField
            className="mt-4"
            label={t('account.confirmLabel')}
            value={word}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            error={fieldError}
            onChange={(e) => {
              setWord(e.target.value)
              setFieldError(null)
            }}
          />
          {deleteFailed ? (
            <div role="alert">
              <StatusNote tone="danger" className="mt-2">
                {t('cloud.deleteError')}
              </StatusNote>
            </div>
          ) : null}
          <div className="mt-6 grid grid-cols-[auto_1fr] gap-2">
            <Button onClick={closeDelete} disabled={deleting}>
              {tc('actions.cancel')}
            </Button>
            <Button type="submit" variant="danger" loading={deleting}>
              {t('cloud.deleteConfirm')}
            </Button>
          </div>
        </form>
      </Dialog>
    </Section>
  )
}
