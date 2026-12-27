import { LogOut, RefreshCw } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { SyncStatusLine } from '../../app/SyncStatusLine'
import { useData } from '../../data/store'
import { PendingChangesError } from '../../data/sync'
import { isCloudConfigured } from '../../lib/supabase'
import { Button, buttonClass } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { TextField } from '../../ui/Field'
import { StatusNote } from '../../ui/primitives'
import { SettingsSubpage, SubSection } from './SettingsLayout'

/** Dialog that asks to type the confirmation word before a destructive action. */
function ConfirmWordDialog({
  open,
  title,
  text,
  confirmLabel,
  errorText,
  busy,
  failed,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  text: string
  confirmLabel: string
  errorText: string
  busy: boolean
  failed: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const { t } = useTranslation('settings')
  const { t: tc } = useTranslation()
  const [word, setWord] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)

  const close = () => {
    if (busy) return
    setWord('')
    setFieldError(null)
    onClose()
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (word.trim() !== t('account.confirmWord')) {
      setFieldError(t('account.confirmError'))
      return
    }
    onConfirm()
  }

  return (
    <Dialog open={open} title={title} onClose={close}>
      <form onSubmit={submit} noValidate>
        <p className="text-sm">{text}</p>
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
        {failed ? (
          <div role="alert">
            <StatusNote tone="danger" className="mt-2">
              {errorText}
            </StatusNote>
          </div>
        ) : null}
        <div className="mt-6 grid grid-cols-[auto_1fr] gap-2">
          <Button onClick={close} disabled={busy}>
            {tc('actions.cancel')}
          </Button>
          <Button type="submit" variant="danger" loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function CloudAccount() {
  const { t } = useTranslation('settings')
  const { t: tc } = useTranslation()
  const { user, sync, syncNow, signOut, deleteAccount } = useData()
  const [signingOut, setSigningOut] = useState(false)
  const [unsent, setUnsent] = useState<number | null>(null)
  const [signOutFailed, setSignOutFailed] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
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

  const remove = async () => {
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
    <SettingsSubpage
      title={t('account.pageTitle')}
      summary={t('account.summaryCloud', { email: user?.email ?? '—' })}
      howItWorks={[t('cloud.syncText')]}
    >
      <SubSection title={t('cloud.syncTitle')}>
        <SyncStatusLine />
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
      </SubSection>

      <SubSection title={t('cloud.deleteTitle')}>
        <p className="text-sm text-muted">{t('cloud.deleteText')}</p>
        <Button variant="danger" className="mt-3" onClick={() => setDeleteOpen(true)}>
          {t('cloud.delete')}
        </Button>
      </SubSection>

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

      <ConfirmWordDialog
        open={deleteOpen}
        title={t('cloud.deleteConfirmTitle')}
        text={t('cloud.deleteConfirmText')}
        confirmLabel={t('cloud.deleteConfirm')}
        errorText={t('cloud.deleteError')}
        busy={deleting}
        failed={deleteFailed}
        onConfirm={() => void remove()}
        onClose={() => {
          setDeleteOpen(false)
          setDeleteFailed(false)
        }}
      />
    </SettingsSubpage>
  )
}

function DeviceAccount() {
  const { t } = useTranslation('settings')
  const { space, leave } = useData()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const wipe = async () => {
    setBusy(true)
    setFailed(false)
    try {
      await leave({ wipe: true })
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  if (space === 'demo') {
    return (
      <SettingsSubpage title={t('account.pageTitle')} summary={t('account.summaryDemo')}>
        <SubSection title={t('account.demoTitle')}>
          <p className="text-sm text-muted">{t('account.demoText')}</p>
          <Button className="mt-3" loading={busy} onClick={() => void wipe()}>
            {t('account.leaveDemo')}
          </Button>
          {failed ? (
            <StatusNote tone="danger" className="mt-2">
              {t('account.error')}
            </StatusNote>
          ) : null}
        </SubSection>
      </SettingsSubpage>
    )
  }

  return (
    <SettingsSubpage title={t('account.pageTitle')} summary={t('account.summaryLocal')}>
      {isCloudConfigured ? (
        <SubSection title={t('account.loginTitle')}>
          <p className="text-sm text-muted">{t('account.loginHint')}</p>
          <Link to="/login" className={`${buttonClass('primary')} mt-3`}>
            {t('account.login')}
          </Link>
        </SubSection>
      ) : null}
      <SubSection title={t('account.wipeSection')}>
        <p className="text-sm text-muted">{t('account.wipeHint')}</p>
        <Button variant="danger" className="mt-3" onClick={() => setOpen(true)}>
          {t('account.wipe')}
        </Button>
      </SubSection>
      <ConfirmWordDialog
        open={open}
        title={t('account.wipeTitle')}
        text={t('account.wipeText')}
        confirmLabel={t('account.confirm')}
        errorText={t('account.error')}
        busy={busy}
        failed={failed}
        onConfirm={() => void wipe()}
        onClose={() => {
          setOpen(false)
          setFailed(false)
        }}
      />
    </SettingsSubpage>
  )
}

export default function AccountSettingsPage() {
  const { space } = useData()
  return space === 'cloud' ? <CloudAccount /> : <DeviceAccount />
}
