import { ChevronRight, Download } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { buildClassifier } from '../../ai/classifier'
import type { DefaultCategoryKey } from '../../core/types'
import { toCsv, toJson } from '../../data/export'
import { useData } from '../../data/store'
import { categoryLabel, useCategoryName } from '../../lib/categories'
import { useFormat } from '../../lib/format'
import { setTheme, storedTheme, type Theme } from '../../lib/theme'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { TextField } from '../../ui/Field'
import { LanguageSelect } from '../../ui/LanguageSelect'
import { PageTitle, Section, StatusNote } from '../../ui/primitives'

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

function ClassifierSection() {
  const { t } = useTranslation('settings')
  const { t: tc } = useTranslation()
  const { data } = useData()
  const f = useFormat()

  const evaluation = useMemo(() => {
    const categoryIdByKey: Partial<Record<DefaultCategoryKey, string>> = {}
    for (const c of data.categories) if (c.key) categoryIdByKey[c.key] = c.id
    return buildClassifier({ categoryIdByKey, corrections: data.classifier_corrections }).evaluation
  }, [data.categories, data.classifier_corrections])

  const perCategory = data.categories.flatMap((c) => {
    const stats = evaluation.perLabel[c.id]
    return stats ? [{ id: c.id, name: categoryLabel(c, tc), ...stats }] : []
  })

  return (
    <Section title={t('classifier.title')}>
      <p className="text-sm text-muted">{t('classifier.explanation')}</p>
      {evaluation.total === 0 ? (
        <StatusNote tone="info" className="mt-3">
          {t('classifier.noData')}
        </StatusNote>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 border-b border-line pb-3">
            <dt>{t('classifier.accuracyLabel')}</dt>
            <dd className="text-right font-medium num">
              {t('classifier.accuracy', {
                pct: f.pct(Math.round(evaluation.accuracy * 100)),
                correct: evaluation.correct,
                total: evaluation.total,
              })}
            </dd>
            <dt>{t('classifier.corrections')}</dt>
            <dd className="text-right font-medium num">{data.classifier_corrections.length}</dd>
          </dl>
          <p className="mt-1 text-sm text-muted">{t('classifier.accuracyHint')}</p>
          <h3 className="mt-4 text-sm font-semibold">{t('classifier.perCategory')}</h3>
          <ul className="mt-1 divide-y divide-line text-sm">
            {perCategory.map((c) => (
              <li key={c.id} className="flex items-baseline justify-between gap-3 py-2">
                <span>{c.name}</span>
                <span className="text-right num">
                  <span className="font-medium">{f.pct(Math.round((c.correct / c.total) * 100))}</span>{' '}
                  <span className="text-muted">({t('classifier.perCategoryValue', { correct: c.correct, total: c.total })})</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Section>
  )
}

function DataSection() {
  const { t } = useTranslation('settings')
  const { data, today } = useData()
  const categoryName = useCategoryName()
  const [result, setResult] = useState<{ ok: boolean; name?: string } | null>(null)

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
      <Button variant="danger" className="mt-3" onClick={() => setOpen(true)}>
        {t('account.wipe')}
      </Button>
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

      <ClassifierSection />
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
