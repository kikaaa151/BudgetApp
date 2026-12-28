import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { DataStore } from '../services/data-store'
import { I18n } from '../services/i18n.service'
import { IconComponent } from '../ui/icon.component'
import type { IconName } from '../ui/icons'
import { TPipe } from '../ui/pipes'

/** Calm one-line sync state for the cloud space. */
@Component({
  selector: 'app-sync-status-line',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TPipe],
  host: { style: 'display:block' },
  template: `
    @if (view(); as v) {
      <div role="status" aria-live="polite" class="sync-line" [class.tone-danger]="v.danger">
        <span><app-icon [name]="v.icon" />{{ v.text }}</span>
        @if (v.danger) {
          <button type="button" class="link" (click)="store.syncNow()">{{ 'actions.retry' | t }}</button>
        }
      </div>
    }
  `,
})
export class SyncStatusLineComponent {
  protected readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly view = computed<{ icon: IconName; text: string; danger: boolean } | null>(() => {
    if (this.store.space() !== 'cloud') return null
    const { status, pending, rejected } = this.store.sync()
    const t = (key: string, params?: Record<string, unknown>) => this.i18n.t(key, params)
    if (status === 'offline')
      return { icon: 'cloud-off', text: pending ? t('sync.offlinePending', { count: pending }) : t('sync.offline'), danger: false }
    if (status === 'error')
      return { icon: 'triangle-alert', text: rejected ? t('sync.rejected', { count: rejected }) : t('sync.error'), danger: true }
    if (status === 'syncing' || pending > 0) return { icon: 'cloud-upload', text: t('sync.syncing'), danger: false }
    return { icon: 'cloud-check', text: t('sync.synced'), danger: false }
  })
}
