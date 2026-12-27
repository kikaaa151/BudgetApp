import { Download, Upload } from 'lucide-react'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { parseBackup, type ParsedBackup } from '../../data/backup'
import { toCsv, toJson } from '../../data/export'
import { useData } from '../../data/store'
import { SyncError } from '../../data/supabaseRepository'
import { useCategoryName } from '../../lib/categories'
import { useFormat } from '../../lib/format'
import { Button, buttonClass } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { StatusNote } from '../../ui/primitives'
import { SettingsSubpage, SubSection } from './SettingsLayout'

const COUNTS = ['expenses', 'categories', 'income_sources', 'fixed_expenses', 'goals', 'recurring_payments', 'classifier_corrections'] as const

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

export default function DataSettingsPage() {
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

  return (
    <SettingsSubpage
      title={t('data.title')}
      summary={space === 'cloud' ? t('data.summaryCloud') : t('data.summaryLocal')}
      howItWorks={[t('data.how1'), t('data.how2')]}
    >
      <SubSection title={t('data.downloadTitle')}>
        <div className="flex flex-wrap gap-2">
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
      </SubSection>

      <SubSection title={t('restore.title')}>
        <p className="text-sm text-muted">{t('restore.explanation')}</p>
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
      </SubSection>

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
    </SettingsSubpage>
  )
}
