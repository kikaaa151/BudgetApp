import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { RouterLink } from '@angular/router'
import { redirectUrl, supabase } from '../../../lib/supabase'
import { AuthService } from '../../services/auth.service'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { ButtonComponent } from '../../ui/button.component'
import { NoticeComponent } from '../../ui/feedback.components'
import { FieldComponent, FieldControlDirective } from '../../ui/form.components'
import { TPipe } from '../../ui/pipes'
import { AuthLayoutComponent, leaveWhenSignedIn } from './auth-layout.component'
import { authErrorKey, validEmail } from './authErrors'
import { ResendButtonComponent, type SendFn } from './email-sent.component'
import { OAuthButtonsComponent } from './oauth-buttons.component'

interface Errors {
  email?: string
  password?: string
  form?: string
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    AuthLayoutComponent,
    ButtonComponent,
    NoticeComponent,
    FieldComponent,
    FieldControlDirective,
    ResendButtonComponent,
    OAuthButtonsComponent,
    TPipe,
  ],
  template: `
    <app-auth-layout [title]="'auth:login.title' | t" [lead]="'auth:login.lead' | t" [back]="store.space() ? '/settings' : '/start'">
      @if (redirectError()) {
        <app-notice tone="danger" [box]="true" role="alert">{{ redirectError() }}</app-notice>
      }
      <form novalidate class="card stack" (submit)="$event.preventDefault(); submit()">
        <app-field [label]="'auth:fields.email' | t" [error]="errors().email ?? null">
          <input
            appControl
            type="email"
            name="email"
            autocomplete="email"
            inputmode="email"
            spellcheck="false"
            [value]="email()"
            (input)="setEmail($any($event.target).value)"
          />
        </app-field>
        <div class="pw">
          <app-field [label]="'auth:fields.password' | t" [error]="errors().password ?? null">
            <input
              appControl
              type="password"
              name="password"
              autocomplete="current-password"
              [value]="password()"
              (input)="setPassword($any($event.target).value)"
            />
          </app-field>
          <a class="link" routerLink="/forgot">{{ 'auth:login.forgot' | t }}</a>
        </div>
        @for (address of unconfirmed(); track address) {
          <app-resend-button [label]="'auth:login.resendConfirm' | t" [send]="resendFor(address)" />
        }
        @if (errors().form) {
          <app-notice tone="danger" role="alert">{{ errors().form }}</app-notice>
        }
        <button appBtn type="submit" variant="primary" [block]="true" [loading]="busy()" [disabled]="oauthBusy()">{{ 'auth:login.submit' | t }}</button>
      </form>

      <div class="card">
        <app-oauth-buttons
          [intro]="'auth:login.or' | t"
          [labels]="{ github: 'auth:login.github' | t, google: 'auth:login.google' | t }"
          [disabled]="busy()"
          (started)="errors.set({})"
          (busyChange)="oauthBusy.set($event)"
        />
      </div>

      <p class="alt sm muted">
        {{ 'auth:login.noAccount' | t }}
        <a class="link" routerLink="/register">{{ 'auth:login.register' | t }}</a>
      </p>
    </app-auth-layout>
  `,
  styles: `
    .pw { display: grid; justify-items: start; gap: 2px; }
    .alt { display: flex; flex-wrap: wrap; align-items: center; gap: 0 8px; padding: 0 4px; }
  `,
})
export default class LoginPage {
  protected readonly store = inject(DataStore)
  private readonly auth = inject(AuthService)
  private readonly i18n = inject(I18n)
  protected readonly email = signal('')
  protected readonly password = signal('')
  protected readonly errors = signal<Errors>({})
  protected readonly busy = signal(false)
  protected readonly oauthBusy = signal(false)
  protected readonly unconfirmed = signal<string[]>([])
  protected readonly redirectError = computed(() => {
    const code = this.auth.redirectError()
    return code ? this.i18n.t(`auth:errors.${authErrorKey(code)}`, { provider: '' }) : null
  })

  constructor() {
    leaveWhenSignedIn()
  }

  protected setEmail(value: string): void {
    this.email.set(value)
    this.unconfirmed.set([])
    this.errors.update((x) => ({ ...x, email: undefined }))
  }

  protected setPassword(value: string): void {
    this.password.set(value)
    this.errors.update((x) => ({ ...x, password: undefined }))
  }

  protected resendFor(email: string): SendFn {
    return async () => (supabase ? supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectUrl() } }) : { error: null })
  }

  protected async submit(): Promise<void> {
    this.auth.clearRedirectError()
    const t = (key: string) => this.i18n.t(key)
    const next: Errors = {}
    if (!validEmail(this.email())) next.email = t('auth:errors.emailInvalid')
    if (!this.password()) next.password = t('auth:errors.passwordRequired')
    this.errors.set(next)
    this.unconfirmed.set([])
    if (next.email || next.password || !supabase) return
    this.busy.set(true)
    const email = this.email().trim()
    const { error } = await supabase.auth.signInWithPassword({ email, password: this.password() })
    this.busy.set(false)
    if (!error) return
    const key = authErrorKey(error)
    if (key === 'invalidCredentials') this.errors.set({ password: t('auth:errors.invalidCredentials') })
    else if (key === 'emailNotConfirmed') {
      this.errors.set({ email: t('auth:errors.emailNotConfirmed') })
      this.unconfirmed.set([email])
    } else this.errors.set({ form: t(`auth:errors.${key}`) })
  }
}
