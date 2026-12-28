import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { RouterLink } from '@angular/router'
import { redirectUrl, supabase } from '../../../lib/supabase'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { ButtonComponent } from '../../ui/button.component'
import { NoticeComponent } from '../../ui/feedback.components'
import { FieldComponent, FieldControlDirective } from '../../ui/form.components'
import { IconComponent } from '../../ui/icon.component'
import { uid } from '../../ui/layout.components'
import { TPipe } from '../../ui/pipes'
import { AuthLayoutComponent, leaveWhenSignedIn, splitTag } from './auth-layout.component'
import { authErrorKey, MIN_PASSWORD_LENGTH, validEmail } from './authErrors'
import { EmailSentComponent, type SendFn } from './email-sent.component'
import { OAuthButtonsComponent } from './oauth-buttons.component'

interface Errors {
  email?: string
  password?: string
  confirm?: string
  consent?: string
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
    IconComponent,
    EmailSentComponent,
    OAuthButtonsComponent,
    TPipe,
  ],
  template: `
    @if (sentTo(); as address) {
      <app-auth-layout [title]="'auth:register.checkTitle' | t" back="/login">
        <app-email-sent [email]="address" [send]="resend" />
        <p class="sm muted pad-x">{{ 'auth:register.checkText' | t }}</p>
        <p class="pad-x"><a class="link" routerLink="/login">{{ 'auth:register.toLogin' | t }}</a></p>
      </app-auth-layout>
    } @else {
      <app-auth-layout [title]="'auth:register.title' | t" [lead]="'auth:register.lead' | t" [back]="store.space() ? '/settings' : '/start'">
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
              (input)="email.set($any($event.target).value); clear('email')"
            />
          </app-field>
          <app-field
            [label]="'auth:fields.newPassword' | t"
            [hint]="'auth:register.passwordHint' | t: { min: min }"
            [error]="errors().password ?? null"
          >
            <input
              appControl
              type="password"
              name="new-password"
              autocomplete="new-password"
              [attr.minlength]="min"
              [value]="password()"
              (input)="password.set($any($event.target).value); clear('password')"
            />
          </app-field>
          <app-field [label]="'auth:fields.confirmPassword' | t" [error]="errors().confirm ?? null">
            <input
              appControl
              type="password"
              name="confirm-password"
              autocomplete="new-password"
              [value]="confirm()"
              (input)="confirm.set($any($event.target).value); clear('confirm')"
            />
          </app-field>
          <div class="consent">
            <div class="row">
              <input
                type="checkbox"
                [id]="consentId"
                [checked]="consent()"
                [attr.aria-invalid]="errors().consent ? 'true' : null"
                [attr.aria-describedby]="errors().consent ? consentId + '-error' : null"
                (change)="consent.set($any($event.target).checked); clear('consent')"
              />
              <label class="sm" [for]="consentId">
                {{ consentText().before }}<a class="inline" routerLink="/privacy">{{ consentText().inner }}</a>{{ consentText().after }}
              </label>
            </div>
            @if (errors().consent) {
              <p class="err sm" role="alert" [id]="consentId + '-error'"><app-icon name="circle-alert" [size]="16" /><span>{{ errors().consent }}</span></p>
            }
          </div>
          <p class="sm muted">{{ 'auth:register.emailNote' | t }}</p>
          @if (errors().form) {
            <app-notice tone="danger" role="alert">{{ errors().form }}</app-notice>
          }
          <button appBtn type="submit" variant="primary" [block]="true" [loading]="busy()" [disabled]="oauthBusy()">{{ 'auth:register.submit' | t }}</button>
        </form>

        <div class="card">
          <app-oauth-buttons
            [intro]="'auth:register.or' | t"
            [labels]="{ github: 'auth:register.github' | t, google: 'auth:register.google' | t }"
            [disabled]="busy()"
            (started)="errors.set({})"
            (busyChange)="oauthBusy.set($event)"
          >
            <p class="sm muted">
              {{ oauthConsent().before }}<a class="inline" routerLink="/privacy">{{ oauthConsent().inner }}</a>{{ oauthConsent().after }}
            </p>
          </app-oauth-buttons>
        </div>

        <p class="alt sm muted">
          {{ 'auth:register.haveAccount' | t }}
          <a class="link" routerLink="/login">{{ 'auth:register.toLogin' | t }}</a>
        </p>
      </app-auth-layout>
    }
  `,
  styles: `
    .consent { display: grid; gap: 4px; }
    .consent .row { display: flex; align-items: flex-start; gap: 10px; }
    .consent input { width: 22px; height: 22px; margin: 11px; flex: none; accent-color: var(--acc); cursor: pointer; }
    .consent label { padding: 12px 0; cursor: pointer; }
    .inline { color: var(--acc-ink); font-weight: 600; text-decoration: underline; text-underline-offset: 4px; padding: 13px 0; }
    .err { display: flex; gap: 6px; align-items: flex-start; color: var(--danger); }
    .alt { display: flex; flex-wrap: wrap; align-items: center; gap: 0 8px; padding: 0 4px; }
    .pad-x { padding: 0 4px; }
  `,
})
export default class RegisterPage {
  protected readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly min = MIN_PASSWORD_LENGTH
  protected readonly consentId = uid('consent')
  protected readonly email = signal('')
  protected readonly password = signal('')
  protected readonly confirm = signal('')
  protected readonly consent = signal(false)
  protected readonly errors = signal<Errors>({})
  protected readonly busy = signal(false)
  protected readonly oauthBusy = signal(false)
  protected readonly sentTo = signal<string | null>(null)
  protected readonly consentText = computed(() => splitTag(this.i18n.t('auth:register.consent'), 'privacy'))
  protected readonly oauthConsent = computed(() => splitTag(this.i18n.t('auth:register.oauthConsent'), 'privacy'))

  constructor() {
    leaveWhenSignedIn()
  }

  protected readonly resend: SendFn = async () => {
    const email = this.sentTo()
    return supabase && email ? supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectUrl() } }) : { error: null }
  }

  protected clear(key: keyof Errors): void {
    this.errors.update((x) => ({ ...x, [key]: undefined, form: undefined }))
  }

  protected async submit(): Promise<void> {
    const t = (key: string, params?: Record<string, unknown>) => this.i18n.t(key, params)
    const next: Errors = {}
    if (!validEmail(this.email())) next.email = t('auth:errors.emailInvalid')
    if (this.password().length < MIN_PASSWORD_LENGTH) next.password = t('auth:errors.passwordShort', { min: MIN_PASSWORD_LENGTH })
    if (!next.password && this.confirm() !== this.password()) next.confirm = t('auth:errors.passwordMismatch')
    if (!this.consent()) next.consent = t('auth:errors.consent')
    this.errors.set(next)
    if (Object.values(next).some(Boolean) || !supabase) return
    this.busy.set(true)
    const address = this.email().trim()
    const { data, error } = await supabase.auth.signUp({ email: address, password: this.password(), options: { emailRedirectTo: redirectUrl() } })
    this.busy.set(false)
    if (error) {
      const key = authErrorKey(error)
      if (key === 'userExists') this.errors.set({ email: t('auth:errors.userExists') })
      else if (key === 'weakPassword') this.errors.set({ password: t('auth:errors.weakPassword', { min: MIN_PASSWORD_LENGTH }) })
      else this.errors.set({ form: t(`auth:errors.${key}`, { provider: '' }) })
      return
    }
    // Without a session, the project requires e-mail confirmation first.
    if (!data.session) this.sentTo.set(address)
  }
}
