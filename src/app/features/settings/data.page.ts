import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { parseBackup, type ParsedBackup } from '../../../data/backup'
import { toCsv, toJson } from '../../../data/export'
import { SyncError } from '../../../data/supabaseRepository'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { ButtonComponent, ConfirmDialogComponent, IconComponent, NoticeComponent, TPipe } from '../../ui'
import { SettingsSubpageComponent, SubSectionComponent } from './settings-layout.component'

const COUNTS = ['expenses', 'categories', 'income_sources', 'fixed_expenses', 'goals', 'recurring_payments', 'classifier_corrections'] as const

function download(name: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

@Component({
  selector: 'app-data-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsSubpageComponent, SubSectionComponent, ButtonComponent, ConfirmDialogComponent, IconComponent, NoticeComponent, TPipe],
  styles: `
    .text {
      font-size: var(--fs-sm);
      color: var(--muted);
      max-width: 65ch;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .gap {
      margin-top: 12px;
    }
    .file {
      cursor: pointer;
    }
    .file:has(input:focus-visible) {
      outline: 2px solid var(--acc-ink);
      outline-offset: 3px;
    }
    .live:not(:empty) {
      margin-top: 8px;
    }
    dl {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 4px 12px;
      margin-top: 12px;
      padding: 12px 0;
      border-block: 1px solid var(--line);
      font-size: var(--fs-sm);
    }
    dd {
      margin: 0;
      text-align: right;
      font-weight: 600;
    }
  `,
  template: `
    <app-settings-subpage [title]="'settings:data.title' | t" [summary]="summary()" [how]="how()">
      <app-sub-section [title]="'settings:data.downloadTitle' | t">
        <div class="actions">
          <button appBtn type="button" variant="primary" icon="download" (click)="run('json')">{{ 'settings:data.exportJson' | t }}</button>
          <button appBtn type="button" icon="download" (click)="run('csv')">{{ 'settings:data.exportCsv' | t }}</button>
        </div>
        <div class="live" aria-live="polite">
          @if (result(); as r) {
            <app-notice [tone]="r.ok ? 'ok' : 'danger'">
              {{ r.ok ? ('settings:data.exported' | t: { name: r.name }) : ('settings:data.exportError' | t) }}
            </app-notice>
          }
        </div>
      </app-sub-section>

      <app-sub-section [title]="'settings:restore.title' | t">
        <p class="text">{{ 'settings:restore.explanation' | t }}</p>
        <label class="btn btn-secondary file gap">
          <app-icon name="upload" />
          {{ 'settings:restore.choose' | t }}
          <input type="file" accept="application/json,.json" class="sr-only" (change)="pick($event)" />
        </label>
        <div class="live" aria-live="polite">
          @if (importState(); as s) {
            <app-notice [tone]="s.tone">{{ s.text }}</app-notice>
          }
        </div>
      </app-sub-section>
    </app-settings-subpage>

    <app-confirm
      [open]="backup() !== null"
      [title]="'settings:restore.confirmTitle' | t"
      [confirmLabel]="'settings:restore.confirm' | t"
      [danger]="true"
      [busy]="restoring()"
      (confirm)="confirm()"
      (cancel)="cancel()"
    >
      @if (preview(); as b) {
        <p class="sm">{{ 'settings:restore.exportedAt' | t: { date: exportedAt() } }}</p>
        <dl>
          @for (table of counts; track table) {
            <dt>{{ 'settings:restore.counts.' + table | t }}</dt>
            <dd class="num">{{ b.counts[table] }}</dd>
          }
        </dl>
        <app-notice class="gap" tone="warn">
          {{ store.space() === 'cloud' ? ('settings:restore.warningCloud' | t) : ('settings:restore.warning' | t) }}
        </app-notice>
      }
    </app-confirm>
  `,
})
export default class DataPage {
  protected readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly counts = COUNTS

  protected readonly result = signal<{ ok: boolean; name?: string } | null>(null)
  protected readonly backup = signal<ParsedBackup | null>(null)
  protected readonly importState = signal<{ tone: 'ok' | 'danger'; text: string } | null>(null)
  protected readonly restoring = signal(false)
  /** Last picked backup; stays while the dialog animates out. */
  protected readonly preview = signal<ParsedBackup | null>(null)

  protected readonly summary = computed(() =>
    this.i18n.t(this.store.space() === 'cloud' ? 'settings:data.summaryCloud' : 'settings:data.summaryLocal'),
  )
  protected readonly how = computed(() => [this.i18n.t('settings:data.how1'), this.i18n.t('settings:data.how2')])
  protected readonly exportedAt = computed(() => {
    const b = this.preview()
    return b ? this.i18n.format().date(b.exportedAt.slice(0, 10)) : ''
  })

  protected run(kind: 'json' | 'csv'): void {
    const name = `rozpocet-${this.store.today()}.${kind}`
    const data = this.store.data()
    try {
      if (kind === 'json') download(name, toJson(data), 'application/json;charset=utf-8')
      else download(name, toCsv(data, (id) => this.i18n.categoryName(data.categories, id)), 'text/csv;charset=utf-8')
      this.result.set({ ok: true, name })
    } catch {
      this.result.set({ ok: false })
    }
  }

  protected async pick(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    this.importState.set(null)
    if (!file) return
    const parsed = parseBackup(await file.text())
    if (parsed.ok) {
      this.preview.set(parsed.backup)
      this.backup.set(parsed.backup)
    } else this.importState.set({ tone: 'danger', text: this.i18n.t(`settings:restore.errors.${parsed.error}`, { detail: parsed.detail ?? '' }) })
  }

  protected cancel(): void {
    if (!this.restoring()) this.backup.set(null)
  }

  protected async confirm(): Promise<void> {
    const backup = this.backup()
    if (!backup || this.restoring()) return
    this.restoring.set(true)
    try {
      await this.store.restore(backup.data)
      this.importState.set({ tone: 'ok', text: this.i18n.t('settings:restore.done', { count: backup.counts.expenses }) })
    } catch (e) {
      const offline = e instanceof SyncError && e.kind === 'offline'
      this.importState.set({ tone: 'danger', text: this.i18n.t(offline ? 'settings:restore.offline' : 'settings:restore.failed') })
    } finally {
      this.backup.set(null)
      this.restoring.set(false)
    }
  }
}
