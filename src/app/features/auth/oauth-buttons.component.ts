import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core'
import { providerSettings, redirectUrl, supabase } from '../../../lib/supabase'
import { AuthService } from '../../services/auth.service'
import { I18n } from '../../services/i18n.service'
import { ButtonComponent } from '../../ui/button.component'
import { NoticeComponent } from '../../ui/feedback.components'
import { authErrorKey } from './authErrors'

export type Provider = 'github' | 'google'
const PROVIDER_NAMES: Record<Provider, string> = { github: 'GitHub', google: 'Google' }

/** GitHub mark (currentColor). */
@Component({
  selector: 'app-github-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', style: 'display:contents' },
  template: `
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" focusable="false">
      <path
        d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
      />
    </svg>
  `,
})
export class GitHubLogoComponent {}

/** Google's multicolour "G" stays unmodified (branding guidelines); on dark it sits on a white square. */
@Component({
  selector: 'app-google-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', class: 'g' },
  template: `
    <svg viewBox="0 0 24 24" focusable="false">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  `,
  styles: `
    :host { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 4px; flex: none; }
    svg { width: 20px; height: 20px; }
    :host-context([data-theme='dark']) { background: #fff; }
    :host-context([data-theme='dark']) svg { width: 15px; height: 15px; }
  `,
})
export class GoogleLogoComponent {}

/**
 * Sign-in and sign-up with GitHub / Google are the same Supabase call: the account is created on the first OAuth sign-in.
 * Projected content goes below the buttons (e.g. the consent note on registration).
 */
@Component({
  selector: 'app-oauth-buttons',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, NoticeComponent, GitHubLogoComponent, GoogleLogoComponent],
  host: { class: 'stack' },
  template: `
    <p class="sm muted">{{ intro() }}</p>
    <button appBtn type="button" [block]="true" [loading]="busy() === 'github'" [disabled]="disabled() || busy() !== null" (click)="start('github')">
      @if (busy() !== 'github') {
        <app-github-logo />
      }
      {{ labels().github }}
    </button>
    <button appBtn type="button" [block]="true" [loading]="busy() === 'google'" [disabled]="disabled() || busy() !== null" (click)="start('google')">
      @if (busy() !== 'google') {
        <app-google-logo />
      }
      {{ labels().google }}
    </button>
    <ng-content />
    @if (error()) {
      <app-notice tone="danger" role="alert">{{ error() }}</app-notice>
    }
  `,
  styles: `:host { gap: 10px; }`,
})
export class OAuthButtonsComponent {
  readonly intro = input.required<string>()
  readonly labels = input.required<Record<Provider, string>>()
  /** Disable the buttons while another action on the page runs. */
  readonly disabled = input(false)
  readonly started = output<void>()
  readonly busyChange = output<boolean>()

  private readonly auth = inject(AuthService)
  private readonly i18n = inject(I18n)
  protected readonly busy = signal<Provider | null>(null)
  protected readonly error = signal<string | null>(null)

  private setBusy(next: Provider | null): void {
    this.busy.set(next)
    this.busyChange.emit(next !== null)
  }

  protected async start(provider: Provider): Promise<void> {
    this.auth.clearRedirectError()
    this.started.emit()
    this.error.set(null)
    if (!supabase) return
    this.setBusy(provider)
    const settings = await providerSettings()
    if (settings && !settings[provider]) {
      this.setBusy(null)
      this.error.set(this.i18n.t('auth:errors.providerDisabled', { provider: PROVIDER_NAMES[provider] }))
      return
    }
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: redirectUrl() } })
    if (error) {
      this.setBusy(null)
      this.error.set(this.i18n.t(`auth:errors.${authErrorKey(error)}`, { provider: PROVIDER_NAMES[provider] }))
    }
  }
}
