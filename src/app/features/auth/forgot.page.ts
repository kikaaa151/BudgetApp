import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core'
import { RouterLink } from '@angular/router'
import { redirectUrl, supabase } from '../../../lib/supabase'
import { I18n } from '../../services/i18n.service'
import { ButtonComponent } from '../../ui/button.component'
import { NoticeComponent } from '../../ui/feedback.components'
import { FieldComponent, FieldControlDirective } from '../../ui/form.components'
import { TPipe } from '../../ui/pipes'
import { AuthLayoutComponent, leaveWhenSignedIn } from './auth-layout.component'
import { authErrorKey, validEmail } from './authErrors'
import { EmailSentComponent, type SendFn } from './email-sent.component'

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AuthLayoutComponent, ButtonComponent, NoticeComponent, FieldComponent, FieldControlDirective, EmailSentComponent, TPipe],
  template: `
    @if (sent()) {
      <app-auth-layout [title]="'auth:forgot.sentTitle' | t" back="/login">
        <app-email-sent [email]="email().trim()" [send]="resend" />
        <p class="sm muted pad-x">{{ 'auth:forgot.sentText' | t }}</p>
        <p class="pad-x"><a class="link" routerLink="/login">{{ 'auth:register.toLogin' | t }}</a></p>
      </app-auth-layout>
    } @else {
      <app-auth-layout [title]="'auth:forgot.title' | t" [lead]="'auth:forgot.lead' | t" back="/login">
        <form novalidate class="card stack" (submit)="$event.preventDefault(); submit()">
          <app-field [label]="'auth:fields.email' | t" [error]="fieldError()">
            <input
              appControl
              type="email"
              name="email"
              autocomplete="email"
              inputmode="email"
              spellcheck="false"
              [value]="email()"
              (input)="email.set($any($event.target).value); fieldError.set(null)"
            />
          </app-field>
          @if (formError()) {
            <app-notice tone="danger" role="alert">{{ formError() }}</app-notice>
          }
          <button appBtn type="submit" variant="primary" [block]="true" [loading]="busy()">{{ 'auth:forgot.submit' | t }}</button>
        </form>
      </app-auth-layout>
    }
  `,
  styles: `.pad-x { padding: 0 4px; }`,
})
export default class ForgotPage {
  private readonly i18n = inject(I18n)
  protected readonly email = signal('')
  protected readonly fieldError = signal<string | null>(null)
  protected readonly formError = signal<string | null>(null)
  protected readonly busy = signal(false)
  protected readonly sent = signal(false)

  constructor() {
    leaveWhenSignedIn()
  }

  private sendLink(address: string): ReturnType<SendFn> {
    return supabase ? supabase.auth.resetPasswordForEmail(address, { redirectTo: redirectUrl('recovery') }) : Promise.resolve({ error: null })
  }

  protected readonly resend: SendFn = () => this.sendLink(this.email().trim())

  protected async submit(): Promise<void> {
    this.formError.set(null)
    if (!validEmail(this.email())) return this.fieldError.set(this.i18n.t('auth:errors.emailInvalid'))
    if (!supabase) return
    this.busy.set(true)
    const { error } = await this.sendLink(this.email().trim())
    this.busy.set(false)
    if (error) this.formError.set(this.i18n.t(`auth:errors.${authErrorKey(error)}`, { provider: '' }))
    else this.sent.set(true)
  }
}
