import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core'
import { Router, RouterLink } from '@angular/router'
import { supabase } from '../../../lib/supabase'
import { AuthService } from '../../services/auth.service'
import { I18n } from '../../services/i18n.service'
import { ButtonComponent } from '../../ui/button.component'
import { NoticeComponent } from '../../ui/feedback.components'
import { FieldComponent, FieldControlDirective } from '../../ui/form.components'
import { TPipe } from '../../ui/pipes'
import { AuthLayoutComponent } from './auth-layout.component'
import { authErrorKey, MIN_PASSWORD_LENGTH } from './authErrors'

interface Errors {
  password?: string
  confirm?: string
  form?: string
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AuthLayoutComponent, ButtonComponent, NoticeComponent, FieldComponent, FieldControlDirective, TPipe],
  template: `
    @if (auth.user(); as user) {
      <app-auth-layout [title]="'auth:reset.title' | t" [lead]="'auth:reset.lead' | t: { email: user.email ?? '' }">
        <form novalidate class="card stack" (submit)="$event.preventDefault(); submit()">
          <input type="email" name="email" autocomplete="username" [value]="user.email ?? ''" readonly hidden />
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
              (input)="password.set($any($event.target).value); errors.set({})"
            />
          </app-field>
          <app-field [label]="'auth:fields.confirmPassword' | t" [error]="errors().confirm ?? null">
            <input
              appControl
              type="password"
              name="confirm-password"
              autocomplete="new-password"
              [value]="confirm()"
              (input)="confirm.set($any($event.target).value); errors.set({})"
            />
          </app-field>
          @if (errors().form) {
            <app-notice tone="danger" role="alert">{{ errors().form }}</app-notice>
          }
          <button appBtn type="submit" variant="primary" [block]="true" [loading]="busy()">{{ 'auth:reset.submit' | t }}</button>
        </form>
      </app-auth-layout>
    } @else {
      <app-auth-layout [title]="'auth:reset.title' | t" back="/login">
        <app-notice tone="danger" [box]="true" role="alert">{{ 'auth:reset.noSession' | t }}</app-notice>
        <p class="pad-x"><a class="link" routerLink="/forgot">{{ 'auth:reset.requestNew' | t }}</a></p>
      </app-auth-layout>
    }
  `,
  styles: `.pad-x { padding: 0 4px; }`,
})
export default class ResetPasswordPage {
  protected readonly auth = inject(AuthService)
  private readonly i18n = inject(I18n)
  private readonly router = inject(Router)
  protected readonly min = MIN_PASSWORD_LENGTH
  protected readonly password = signal('')
  protected readonly confirm = signal('')
  protected readonly errors = signal<Errors>({})
  protected readonly busy = signal(false)

  protected async submit(): Promise<void> {
    const t = (key: string, params?: Record<string, unknown>) => this.i18n.t(key, params)
    const next: Errors = {}
    if (this.password().length < MIN_PASSWORD_LENGTH) next.password = t('auth:errors.passwordShort', { min: MIN_PASSWORD_LENGTH })
    else if (this.confirm() !== this.password()) next.confirm = t('auth:errors.passwordMismatch')
    this.errors.set(next)
    if (next.password || next.confirm || !supabase) return
    this.busy.set(true)
    const { error } = await supabase.auth.updateUser({ password: this.password() })
    this.busy.set(false)
    if (error) {
      const key = authErrorKey(error)
      if (key === 'weakPassword' || key === 'samePassword') this.errors.set({ password: t(`auth:errors.${key}`, { min: MIN_PASSWORD_LENGTH }) })
      else this.errors.set({ form: t(`auth:errors.${key}`, { provider: '' }) })
      return
    }
    this.auth.endRecovery()
    void this.router.navigateByUrl('/dashboard', { replaceUrl: true })
  }
}
