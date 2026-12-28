import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core'
import { RouterLink } from '@angular/router'
import { PendingChangesError } from '../../../data/sync'
import { isCloudConfigured } from '../../../lib/supabase'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import {
  ButtonComponent,
  ConfirmDialogComponent,
  FieldComponent,
  FieldControlDirective,
  IconComponent,
  NoticeComponent,
  SheetComponent,
  TPipe,
  uid,
  type IconName,
} from '../../ui'
import { SettingsSubpageComponent, SubSectionComponent } from './settings-layout.component'

/** Sheet that asks to type the confirmation word before a destructive action. */
@Component({
  selector: 'app-confirm-word',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SheetComponent, ButtonComponent, FieldComponent, FieldControlDirective, NoticeComponent, TPipe],
  template: `
    <app-sheet [open]="open()" [title]="title()" (closeRequest)="close()">
      <form [id]="formId" novalidate (submit)="submit($event)">
        <p class="sm">{{ text() }}</p>
        <app-field style="margin-top: 16px" [label]="'settings:account.confirmLabel' | t" [error]="fieldError()">
          <input
            appControl
            type="text"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
            [value]="word()"
            (input)="onInput($any($event.target).value)"
          />
        </app-field>
        @if (failed()) {
          <div role="alert" style="margin-top: 8px">
            <app-notice tone="danger">{{ errorText() }}</app-notice>
          </div>
        }
      </form>
      <div sheet-actions>
        <button appBtn variant="ghost" type="button" [disabled]="busy()" (click)="close()">{{ 'actions.cancel' | t }}</button>
        <button appBtn variant="danger" type="submit" [attr.form]="formId" [loading]="busy()">{{ confirmLabel() }}</button>
      </div>
    </app-sheet>
  `,
})
export class ConfirmWordComponent {
  readonly open = input.required<boolean>()
  readonly title = input.required<string>()
  readonly text = input.required<string>()
  readonly confirmLabel = input.required<string>()
  readonly errorText = input.required<string>()
  readonly busy = input(false)
  readonly failed = input(false)
  readonly confirm = output<void>()
  readonly closed = output<void>()

  private readonly i18n = inject(I18n)
  protected readonly formId = uid('confirm-word')
  protected readonly word = signal('')
  protected readonly fieldError = signal<string | null>(null)

  constructor() {
    effect(() => {
      if (!this.open()) {
        this.word.set('')
        this.fieldError.set(null)
      }
    })
  }

  protected onInput(value: string): void {
    this.word.set(value)
    this.fieldError.set(null)
  }

  protected close(): void {
    if (!this.busy()) this.closed.emit()
  }

  protected submit(event: Event): void {
    event.preventDefault()
    if (this.busy()) return
    if (this.word().trim() !== this.i18n.t('settings:account.confirmWord')) {
      this.fieldError.set(this.i18n.t('settings:account.confirmError'))
      return
    }
    this.confirm.emit()
  }
}

@Component({
  selector: 'app-account-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    SettingsSubpageComponent,
    SubSectionComponent,
    ButtonComponent,
    ConfirmDialogComponent,
    ConfirmWordComponent,
    IconComponent,
    NoticeComponent,
    TPipe,
  ],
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
      margin-top: 12px;
    }
    .gap {
      margin-top: 8px;
    }
    .sync {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      font-size: var(--fs-sm);
      color: var(--muted);
      padding: 4px 0;
    }
    .sync.danger {
      color: var(--danger);
    }
  `,
  template: `
    @switch (store.space()) {
      @case ('cloud') {
        <app-settings-subpage
          [title]="'settings:account.pageTitle' | t"
          [summary]="'settings:account.summaryCloud' | t: { email: store.user()?.email ?? '—' }"
          [how]="cloudHow()"
        >
          <app-sub-section [title]="'settings:cloud.syncTitle' | t">
            <p class="sync" [class.danger]="sync().danger" role="status" aria-live="polite">
              <app-icon [name]="sync().icon" />{{ sync().text }}
            </p>
            <div class="actions">
              <button appBtn type="button" icon="refresh" [loading]="store.sync().status === 'syncing'" (click)="syncNow()">
                {{ 'settings:cloud.syncNow' | t }}
              </button>
              <button appBtn type="button" icon="log-out" [loading]="signingOut()" (click)="signOut()">
                {{ 'settings:cloud.signOut' | t }}
              </button>
            </div>
            @if (signOutFailed()) {
              <app-notice class="gap" tone="danger" role="alert">{{ 'settings:cloud.signOutError' | t }}</app-notice>
            }
          </app-sub-section>

          <app-sub-section [title]="'settings:cloud.deleteTitle' | t">
            <p class="text">{{ 'settings:cloud.deleteText' | t }}</p>
            <div class="actions">
              <button appBtn type="button" variant="danger" icon="trash" (click)="deleteOpen.set(true)">{{ 'settings:cloud.delete' | t }}</button>
            </div>
          </app-sub-section>
        </app-settings-subpage>

        <app-confirm
          [open]="unsent() !== null"
          [title]="'settings:cloud.unsentTitle' | t"
          [message]="'settings:cloud.unsentText' | t: { count: unsent() ?? 0 }"
          [confirmLabel]="'settings:cloud.signOutAnyway' | t"
          [danger]="true"
          [busy]="signingOut()"
          (confirm)="signOut(true)"
          (cancel)="!signingOut() && unsent.set(null)"
        />

        <app-confirm-word
          [open]="deleteOpen()"
          [title]="'settings:cloud.deleteConfirmTitle' | t"
          [text]="'settings:cloud.deleteConfirmText' | t"
          [confirmLabel]="'settings:cloud.deleteConfirm' | t"
          [errorText]="'settings:cloud.deleteError' | t"
          [busy]="busy()"
          [failed]="failed()"
          (confirm)="deleteAccount()"
          (closed)="closeConfirm()"
        />
      }
      @case ('demo') {
        <app-settings-subpage [title]="'settings:account.pageTitle' | t" [summary]="'settings:account.summaryDemo' | t">
          <app-sub-section [title]="'settings:account.demoTitle' | t">
            <p class="text">{{ 'settings:account.demoText' | t }}</p>
            <div class="actions">
              <button appBtn type="button" icon="log-out" [loading]="busy()" (click)="wipe()">{{ 'settings:account.leaveDemo' | t }}</button>
            </div>
            @if (failed()) {
              <app-notice class="gap" tone="danger" role="alert">{{ 'settings:account.error' | t }}</app-notice>
            }
          </app-sub-section>
        </app-settings-subpage>
      }
      @default {
        <app-settings-subpage [title]="'settings:account.pageTitle' | t" [summary]="'settings:account.summaryLocal' | t">
          @if (cloudConfigured) {
            <app-sub-section [title]="'settings:account.loginTitle' | t">
              <p class="text">{{ 'settings:account.loginHint' | t }}</p>
              <div class="actions">
                <a appBtn variant="primary" icon="log-in" routerLink="/login">{{ 'settings:account.login' | t }}</a>
              </div>
            </app-sub-section>
          }
          <app-sub-section [title]="'settings:account.wipeSection' | t">
            <p class="text">{{ 'settings:account.wipeHint' | t }}</p>
            <div class="actions">
              <button appBtn type="button" variant="danger" icon="trash" (click)="deleteOpen.set(true)">{{ 'settings:account.wipe' | t }}</button>
            </div>
          </app-sub-section>
        </app-settings-subpage>

        <app-confirm-word
          [open]="deleteOpen()"
          [title]="'settings:account.wipeTitle' | t"
          [text]="'settings:account.wipeText' | t"
          [confirmLabel]="'settings:account.confirm' | t"
          [errorText]="'settings:account.error' | t"
          [busy]="busy()"
          [failed]="failed()"
          (confirm)="wipe()"
          (closed)="closeConfirm()"
        />
      }
    }
  `,
})
export default class AccountPage {
  protected readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly cloudConfigured = isCloudConfigured
  protected readonly cloudHow = computed(() => [this.i18n.t('settings:cloud.syncText')])

  protected readonly signingOut = signal(false)
  protected readonly signOutFailed = signal(false)
  protected readonly unsent = signal<number | null>(null)
  protected readonly deleteOpen = signal(false)
  /** Delete account / wipe device / leave demo in progress, and whether it failed. */
  protected readonly busy = signal(false)
  protected readonly failed = signal(false)

  protected readonly sync = computed<{ icon: IconName; text: string; danger: boolean }>(() => {
    const { status, pending, rejected } = this.store.sync()
    const t = (key: string, count?: number) => this.i18n.t(key, count === undefined ? undefined : { count })
    if (status === 'offline') return { icon: 'cloud-off', text: pending ? t('sync.offlinePending', pending) : t('sync.offline'), danger: false }
    if (status === 'error') return { icon: 'triangle-alert', text: rejected ? t('sync.rejected', rejected) : t('sync.error'), danger: true }
    if (status === 'syncing' || pending > 0) return { icon: 'cloud-upload', text: t('sync.syncing'), danger: false }
    return { icon: 'cloud-check', text: t('sync.synced'), danger: false }
  })

  protected syncNow(): void {
    void this.store.syncNow()
  }

  protected async signOut(force = false): Promise<void> {
    this.signingOut.set(true)
    this.signOutFailed.set(false)
    try {
      await this.store.signOut({ force })
    } catch (e) {
      if (e instanceof PendingChangesError) this.unsent.set(e.pending)
      else {
        this.unsent.set(null)
        this.signOutFailed.set(true)
      }
      this.signingOut.set(false)
    }
  }

  protected async deleteAccount(): Promise<void> {
    await this.run(() => this.store.deleteAccount())
  }

  protected async wipe(): Promise<void> {
    await this.run(() => this.store.leave({ wipe: true }))
  }

  protected closeConfirm(): void {
    this.deleteOpen.set(false)
    this.failed.set(false)
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true)
    this.failed.set(false)
    try {
      await action()
    } catch {
      this.failed.set(true)
      this.busy.set(false)
    }
  }
}
