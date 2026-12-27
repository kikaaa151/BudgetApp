import { ChevronRight, Download, Upload } from 'lucide-react'
import { Fragment, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { parseBackup, type ParsedBackup } from '../../data/backup'
import { toCsv, toJson } from '../../data/export'
import { useData } from '../../data/store'
import { SyncError } from '../../data/supabaseRepository'
import { useCategoryName } from '../../lib/categories'
import { useFormat } from '../../lib/format'
import { isCloudConfigured } from '../../lib/supabase'
import { setTheme, storedTheme, type Theme } from '../../lib/theme'
import { Button, buttonClass } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { TextField } from '../../ui/Field'
import { LanguageSelect } from '../../ui/LanguageSelect'
import { PageTitle, Section, StatusNote } from '../../ui/primitives'
import { CloudAccountSection } from './CloudAccountSection'

const APP_VERSION = (import.meta.env.VITE_APP_VERSION as string | undefined) ?? '0.1.0'
const THEMES: readonly Theme[] = ['system', 'light', 'dark']

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function LinkRow({ to, title, hint }: { to: string; title: string; hint: string }) {
  return (
    <li>
      <Link to={to} className="-mx-2 flex min-h-11 items-center justify-between gap-3 rounded-sm px-2 py-3 hover:bg-accent-soft">
        <span className="min-w-0">
          <span className="block font-medium">{title}</span>
          <span className="block text-sm text-muted">{hint}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
      </Link>
    </li>
  )
}

function DataSection() {
  const { t } = useTranslation('settings')
  const { t: tc } = useTranslation()
  const { data, today, restore, space } = useData()
  const f = useFormat()
  const categoryName = useCategoryName()
  const [result, setResult] = useState<{ ok: boolean; name?: string } | null>(null)
  const [backup, setBackup] = useState<ParsedBackup | null>(null)
  const [importState, setImportState] = useState<{ tone: 'ok' | 'danger'; text: string } | null>(null)
  const [restoring, setRestoring] = useState(false)

  const run = (kind: 'json' | 'csv') => {
    const name = `rozpocet-${today}.${kind}`
    try {
      if (kind === 'json') download(name, toJson(data), 'application/json;charset=utf-8')
      else download(name, toCsv(data, categoryName), 'text/csv;charset=utf-8')
      setResult({ ok: true, name })
    } catch {
      setResult({ ok: false })
    }
  }

  const pick = async (file: File | undefined) => {
    setImportState(null)
    if (!file) return
    const parsed = parseBackup(await file.text())
    if (parsed.ok) setBackup(parsed.backup)
    else setImportState({ tone: 'danger', text: t(`restore.errors.${parsed.error}`, { detail: parsed.detail ?? '' }) })
  }

  const confirm = async () => {
    if (!backup) return
    setRestoring(true)
    try {
      await restore(backup.data)
      setImportState({ tone: 'ok', text: t('restore.done', { count: backup.counts.expenses }) })
      setBackup(null)
    } catch (e) {
      setImportState({ tone: 'danger', text: e instanceof SyncError && e.kind === 'offline' ? t('restore.offline') : t('restore.failed') })
      setBackup(null)
    } finally {
      setRestoring(false)
    }
  }

  const COUNTS = ['expenses', 'categories', 'income_sources', 'fixed_expenses', 'goals', 'recurring_payments', 'classifier_corrections'] as const

  return (
    <Section title={t('data.title')}>
      <p className="text-sm text-muted">{t('data.explanation')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" icon={Download} onClick={() => run('json')}>
          {t('data.exportJson')}
        </Button>
        <Button icon={Download} onClick={() => run('csv')}>
          {t('data.exportCsv')}
        </Button>
      </div>
      <div aria-live="polite">
        {result ? (
          <StatusNote tone={result.ok ? 'ok' : 'danger'} className="mt-2">
            {result.ok ? t('data.exported', { name: result.name }) : t('data.exportError')}
          </StatusNote>
        ) : null}
      </div>

      <h3 className="mt-6 text-sm font-semibold">{t('restore.title')}</h3>
      <p className="mt-1 text-sm text-muted">{t('restore.explanation')}</p>
      <label className={`${buttonClass('secondary')} mt-3 cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-accent`}>
        <Upload className="size-5" aria-hidden />
        {t('restore.choose')}
        <input
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={(e) => {
            void pick(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </label>
      <div aria-live="polite">
        {importState ? (
          <StatusNote tone={importState.tone} className="mt-2">
            {importState.text}
          </StatusNote>
        ) : null}
      </div>

      <Dialog open={backup !== null} title={t('restore.confirmTitle')} onClose={() => !restoring && setBackup(null)}>
        {backup ? (
          <>
            <p className="text-sm">{t('restore.exportedAt', { date: f.date(backup.exportedAt.slice(0, 10)) })}</p>
            <dl className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 border-y border-line py-3 text-sm">
              {COUNTS.map((table) => (
                <Fragment key={table}>
                  <dt>{t(`restore.counts.${table}`)}</dt>
                  <dd className="text-right font-medium num">{backup.counts[table]}</dd>
                </Fragment>
              ))}
            </dl>
            <StatusNote tone="warning" className="mt-3">
              {space === 'cloud' ? t('restore.warningCloud') : t('restore.warning')}
            </StatusNote>
            <div className="mt-6 grid grid-cols-[auto_1fr] gap-2">
              <Button onClick={() => setBackup(null)} disabled={restoring}>
                {tc('actions.cancel')}
              </Button>
              <Button variant="danger" loading={restoring} onClick={() => void confirm()}>
                {t('restore.confirm')}
              </Button>
            </div>
          </>
        ) : null}
      </Dialog>
    </Section>
  )
}

function AccountSection() {
  const { t } = useTranslation('settings')
  const { t: tc } = useTranslation()
  const { space, leave } = useData()
  const [open, setOpen] = useState(false)
  const [word, setWord] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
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

  const close = () => {
    if (busy) return
    setOpen(false)
    setWord('')
    setFieldError(null)
    setFailed(false)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (word.trim() !== t('account.confirmWord')) {
      setFieldError(t('account.confirmError'))
      return
    }
    void wipe()
  }

  if (space === 'cloud') return <CloudAccountSection />

  if (space === 'demo') {
    return (
      <Section title={t('account.demoTitle')}>
        <p className="text-sm text-muted">{t('account.demoText')}</p>
        <Button className="mt-3" loading={busy} onClick={() => void wipe()}>
          {t('account.leaveDemo')}
        </Button>
        {failed ? (
          <StatusNote tone="danger" className="mt-2">
            {t('account.error')}
          </StatusNote>
        ) : null}
      </Section>
    )
  }

  return (
    <Section title={t('account.title')}>
      <p className="text-sm text-muted">{t('account.localText')}</p>
      {isCloudConfigured ? <p className="mt-3 text-sm text-muted">{t('account.loginHint')}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {isCloudConfigured ? (
          <Link to="/login" className={buttonClass('secondary')}>
            {t('account.login')}
          </Link>
        ) : null}
        <Button variant="danger" onClick={() => setOpen(true)}>
          {t('account.wipe')}
        </Button>
      </div>
      <Dialog open={open} title={t('account.wipeTitle')} onClose={close}>
        <form onSubmit={submit} noValidate>
          <p className="text-sm">{t('account.wipeText')}</p>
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
            <StatusNote tone="danger" className="mt-2">
              {t('account.error')}
            </StatusNote>
          ) : null}
          <div className="mt-6 grid grid-cols-[auto_1fr] gap-2">
            <Button onClick={close} disabled={busy}>
              {tc('actions.cancel')}
            </Button>
            <Button type="submit" variant="danger" loading={busy}>
              {t('account.confirm')}
            </Button>
          </div>
        </form>
      </Dialog>
    </Section>
  )
}

export default function SettingsPage() {
  const { t } = useTranslation('settings')
  const { saveProfile } = useData()
  const [theme, setThemeState] = useState<Theme>(storedTheme)
  const [languageError, setLanguageError] = useState(false)

  return (
    <div className="max-w-[720px]">
      <PageTitle>{t('title')}</PageTitle>

      <Section title={t('budget.title')}>
        <ul className="divide-y divide-line">
          <LinkRow to="/settings/budget" title={t('budget.edit')} hint={t('budget.editHint')} />
          <LinkRow to="/expenses/recurring" title={t('budget.recurring')} hint={t('budget.recurringHint')} />
          <LinkRow to="/expenses/import" title={t('budget.import')} hint={t('budget.importHint')} />
        </ul>
      </Section>

      <Section title={t('appearance.title')}>
        <fieldset>
          <legend className="mb-1 text-sm font-medium">{t('appearance.theme')}</legend>
          <div className="grid divide-y divide-line overflow-hidden rounded-sm border border-line-strong sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {THEMES.map((value) => (
              <label
                key={value}
                className={`flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-accent ${
                  theme === value ? 'bg-accent-soft font-medium' : 'hover:bg-accent-soft'
                }`}
              >
                <input
                  type="radio"
                  name="theme"
                  value={value}
                  checked={theme === value}
                  onChange={() => {
                    setTheme(value)
                    setThemeState(value)
                  }}
                  className="size-4 accent-[var(--c-accent)] focus-visible:outline-none"
                />
                {t(`appearance.${value}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-6">
          <LanguageSelect
            onChange={(language) => {
              setLanguageError(false)
              saveProfile({ language }).catch(() => setLanguageError(true))
            }}
          />
          {languageError ? (
            <StatusNote tone="danger" className="mt-2">
              {t('language.saveError')}
            </StatusNote>
          ) : null}
        </div>
      </Section>

      <DataSection />
      <AccountSection />

      <footer className="grid gap-1 border-t border-line pt-6 text-sm text-muted">
        <p>{t('footer.notAdvice')}</p>
        <Link to="/privacy" className="inline-flex min-h-11 items-center self-start font-medium text-accent">
          {t('footer.privacy')}
        </Link>
        <p>{t('footer.version', { version: APP_VERSION })}</p>
      </footer>
    </div>
  )
}
