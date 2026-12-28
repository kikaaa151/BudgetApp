import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { SyncError } from '../../../data/supabaseRepository'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { ButtonComponent } from '../../ui/button.component'
import { NoticeComponent } from '../../ui/feedback.components'
import { TPipe } from '../../ui/pipes'
import { AuthLayoutComponent } from './auth-layout.component'

/** Shown once after sign-in when this device has local data (rendered by the gate). */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AuthLayoutComponent, ButtonComponent, NoticeComponent, TPipe],
  template: `
    <app-auth-layout
      [title]="(upload() ? 'auth:move.uploadTitle' : 'auth:move.keepTitle') | t"
      [lead]="(upload() ? 'auth:move.uploadLead' : 'auth:move.keepLead') | t"
    >
      <div class="card stack">
        <p class="sm muted">{{ 'auth:move.localStays' | t }}</p>
        @if (!upload()) {
          <app-notice tone="warn">{{ 'auth:move.replaceWarning' | t }}</app-notice>
        }
        @if (error()) {
          <app-notice tone="danger" role="alert">{{ error() }}</app-notice>
        }
        <div class="stack actions">
          @if (upload()) {
            <button appBtn type="button" variant="primary" [block]="true" [loading]="busy() === 'upload'" [disabled]="busy() !== null" (click)="choose('upload')">
              {{ 'auth:move.upload' | t }}
            </button>
            <button appBtn type="button" [block]="true" [loading]="busy() === 'keep'" [disabled]="busy() !== null" (click)="choose('keep')">
              {{ 'auth:move.startEmpty' | t }}
            </button>
          } @else {
            <button appBtn type="button" variant="primary" [block]="true" [loading]="busy() === 'keep'" [disabled]="busy() !== null" (click)="choose('keep')">
              {{ 'auth:move.keep' | t }}
            </button>
            <button appBtn type="button" variant="danger" [block]="true" [loading]="busy() === 'upload'" [disabled]="busy() !== null" (click)="choose('upload')">
              {{ 'auth:move.replace' | t }}
            </button>
          }
        </div>
      </div>
    </app-auth-layout>
  `,
  styles: `
    .actions { gap: 10px; padding-top: 8px; }
    .actions .btn { height: auto; padding-top: 12px; padding-bottom: 12px; }
  `,
})
export default class MoveLocalDataPage {
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly upload = computed(() => this.store.migration() === 'upload')
  protected readonly busy = signal<'upload' | 'keep' | null>(null)
  protected readonly error = signal<string | null>(null)

  protected async choose(choice: 'upload' | 'keep'): Promise<void> {
    this.busy.set(choice)
    this.error.set(null)
    try {
      await this.store.resolveMigration(choice)
    } catch (e) {
      this.error.set(this.i18n.t(e instanceof SyncError && e.kind === 'offline' ? 'auth:move.offline' : 'auth:move.failed'))
      this.busy.set(null)
    }
  }
}
