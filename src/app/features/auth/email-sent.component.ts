import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, type OnInit } from '@angular/core'
import { I18n } from '../../services/i18n.service'
import { ButtonComponent } from '../../ui/button.component'
import { NoticeComponent, type Tone } from '../../ui/feedback.components'
import { TPipe } from '../../ui/pipes'
import { authErrorKey } from './authErrors'
import { cooldownLeft, resendOutcome, type ResendOutcome } from './resend'

export type SendFn = () => Promise<{ error: unknown }>

/** Secondary "send again" button with a 60 s cooldown and a clear message for the e-mail rate limit. */
@Component({
  selector: 'app-resend-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, NoticeComponent],
  host: { class: 'stack', style: 'gap:8px' },
  template: `
    <div>
      <button appBtn type="button" [loading]="busy()" [disabled]="left() > 0 || result()?.outcome === 'rateLimited'" (click)="click()">
        {{ left() > 0 ? i18n.t('auth:sent.wait', { label: label(), seconds: left() }) : label() }}
      </button>
    </div>
    <div aria-live="polite">
      @if (result(); as r) {
        <app-notice [tone]="tone()">{{ r.text }}</app-notice>
      }
    </div>
  `,
})
export class ResendButtonComponent implements OnInit {
  readonly label = input.required<string>()
  readonly send = input.required<SendFn>()
  /** Start in the cooldown, e.g. right after the first e-mail went out. */
  readonly startCooling = input(false)

  protected readonly i18n = inject(I18n)
  private readonly sentAt = signal<number | null>(null)
  private readonly now = signal(Date.now())
  protected readonly busy = signal(false)
  protected readonly result = signal<{ outcome: ResendOutcome; text: string } | null>(null)
  protected readonly left = computed(() => cooldownLeft(this.sentAt(), this.now()))
  protected readonly tone = computed<Tone>(() => {
    const outcome = this.result()?.outcome
    return outcome === 'sent' ? 'ok' : outcome === 'rateLimited' ? 'warn' : 'danger'
  })

  constructor() {
    effect((onCleanup) => {
      if (this.left() <= 0) return
      const id = window.setInterval(() => this.now.set(Date.now()), 1000)
      onCleanup(() => window.clearInterval(id))
    })
  }

  ngOnInit(): void {
    if (this.startCooling()) this.markSent()
  }

  private markSent(): void {
    const at = Date.now()
    this.sentAt.set(at)
    this.now.set(at)
  }

  protected async click(): Promise<void> {
    this.busy.set(true)
    this.result.set(null)
    let error: unknown
    try {
      error = (await this.send()()).error
    } catch (e) {
      error = e
    }
    this.busy.set(false)
    const outcome = resendOutcome(error)
    if (outcome === 'sent') this.markSent()
    const text =
      outcome === 'sent'
        ? this.i18n.t('auth:sent.resent')
        : outcome === 'rateLimited'
          ? this.i18n.t('auth:errors.emailRateLimit')
          : this.i18n.t(`auth:errors.${authErrorKey(error)}`, { provider: '' })
    this.result.set({ outcome, text })
  }
}

/** Shown after an e-mail went out (sign-up confirmation, password reset). */
@Component({
  selector: 'app-email-sent',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ResendButtonComponent, TPipe],
  host: { class: 'card stack' },
  template: `
    <div role="status" class="stack" style="gap:6px">
      <p class="strong mail">{{ 'auth:sent.title' | t: { email: email() } }}</p>
      <p class="sm muted">{{ 'auth:sent.delay' | t }}</p>
    </div>
    <app-resend-button [label]="'auth:sent.resend' | t" [send]="send()" [startCooling]="true" />
  `,
  styles: `.mail { overflow-wrap: anywhere; }`,
})
export class EmailSentComponent {
  readonly email = input.required<string>()
  readonly send = input.required<SendFn>()
}
