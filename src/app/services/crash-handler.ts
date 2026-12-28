import { ErrorHandler, Injectable } from '@angular/core'
import { openDB } from 'idb'
import i18n from '../../i18n/i18n'
import { env } from '../../environments/env'

async function downloadRawData(): Promise<void> {
  const database = await openDB('budgetapp')
  const dump: Record<string, unknown[]> = {}
  for (const store of [...database.objectStoreNames]) dump[store] = await database.getAll(store)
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

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/** Replaces the app with a plain-DOM crash screen (reload, rescue download, wipe), like the old ErrorBoundary. */
function renderCrash(error: unknown): void {
  if (document.getElementById('crash')) return
  const t = (key: string) => i18n.t(`common:crash.${key}`)
  const main = el('main', 'crash')
  main.id = 'crash'
  main.setAttribute('role', 'alert')
  main.append(el('h1', 'crash-title', t('title')), el('p', 'muted', t('body')))
  main.append(el('p', 'crash-detail', error instanceof Error ? error.message : String(error)))

  const reload = el('button', 'btn btn-primary btn-block', t('reload'))
  reload.type = 'button'
  reload.onclick = () => window.location.reload()
  const failed = el('p', 'note note-danger', t('downloadFailed'))
  failed.hidden = true
  const download = el('button', 'btn btn-secondary btn-block', t('download'))
  download.type = 'button'
  download.onclick = () => void downloadRawData().catch(() => (failed.hidden = false))

  const wipeBox = el('div', 'crash-wipe')
  const wipe = el('button', 'btn btn-danger btn-block', t('wipe'))
  wipe.type = 'button'
  let confirmWipe = false
  wipe.onclick = () => {
    if (!confirmWipe) {
      confirmWipe = true
      wipe.textContent = t('wipeConfirm')
      return
    }
    void wipeDevice().then(() => window.location.replace(`${env.baseHref}#/start`))
  }
  wipeBox.append(el('p', 'sm muted', t('wipeHint')), wipe)
  main.append(reload, download, failed, wipeBox)

  for (const child of [...document.body.children]) if (child.tagName !== 'SCRIPT') (child as HTMLElement).hidden = true
  document.body.append(main)
  reload.focus()
}

@Injectable()
export class CrashHandler implements ErrorHandler {
  handleError(error: unknown): void {
    console.error(error)
    renderCrash(error)
  }
}
