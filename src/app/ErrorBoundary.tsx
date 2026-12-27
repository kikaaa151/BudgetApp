import { openDB } from 'idb'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import i18n from '../i18n'
import { buttonClass } from '../ui/Button'

interface State {
  error: Error | null
  confirmWipe: boolean
  downloadFailed: boolean
}

async function downloadRawData(): Promise<void> {
  const database = await openDB('budgetapp')
  const stores = [...database.objectStoreNames]
  const dump: Record<string, unknown[]> = {}
  for (const store of stores) dump[store] = await database.getAll(store)
  database.close()
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), raw: dump }, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `rozpocet-zachrana-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function wipeDevice(): Promise<void> {
  localStorage.removeItem('budgetapp.space')
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('budgetapp')
    request.onsuccess = request.onerror = request.onblocked = () => resolve()
  })
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, confirmWipe: false, downloadFailed: false }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info.componentStack)
  }

  render() {
    const { error, confirmWipe, downloadFailed } = this.state
    if (!error) return this.props.children
    const t = (key: string) => i18n.t(`common:crash.${key}`)
    return (
      <main role="alert" className="mx-auto flex min-h-dvh max-w-[480px] flex-col gap-4 px-4 pt-12 pb-8">
        <h1 className="text-lg font-semibold">{t('title')}</h1>
        <p className="text-muted">{t('body')}</p>
        <p className="rounded-sm border border-line bg-surface p-3 font-mono text-xs break-words text-muted">{error.message}</p>
        <button type="button" className={buttonClass('primary', true)} onClick={() => window.location.reload()}>
          {t('reload')}
        </button>
        <button
          type="button"
          className={buttonClass('secondary', true)}
          onClick={() => void downloadRawData().catch(() => this.setState({ downloadFailed: true }))}
        >
          {t('download')}
        </button>
        {downloadFailed ? <p className="text-sm text-danger">{t('downloadFailed')}</p> : null}
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-sm text-muted">{t('wipeHint')}</p>
          <button
            type="button"
            className={`${buttonClass('danger', true)} mt-3`}
            onClick={() => {
              if (!confirmWipe) return this.setState({ confirmWipe: true })
              void wipeDevice().then(() => window.location.replace(`${import.meta.env.BASE_URL}#/start`))
            }}
          >
            {confirmWipe ? t('wipeConfirm') : t('wipe')}
          </button>
        </div>
      </main>
    )
  }
}
