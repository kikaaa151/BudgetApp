import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  model,
  output,
  signal,
  viewChildren,
} from '@angular/core'
import { ButtonComponent } from './button.component'
import { IconComponent } from './icon.component'
import type { IconName } from './icons'
import { TPipe } from './pipes'

export type Tone = 'ok' | 'warn' | 'danger' | 'info'
const TONE_ICON: Record<Tone, IconName> = { ok: 'circle-check', warn: 'triangle-alert', danger: 'circle-alert', info: 'info' }

/**
 * `<app-notice tone="warn">text</app-notice>` – inline coloured note with icon (StatusNote).
 * `box` = bordered surface block (Alert). Optional `icon` overrides the tone icon.
 */
@Component({
  selector: 'app-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { '[class]': 'box() ? "notice notice-" + tone() : "note note-" + tone()' },
  template: `<app-icon [name]="icon() ?? iconFor()" /><span><ng-content /></span>`,
})
export class NoticeComponent {
  readonly tone = input<Tone>('info')
  readonly box = input(false)
  readonly icon = input<IconName | null>(null)
  protected readonly iconFor = computed(() => TONE_ICON[this.tone()])
}

/** `<app-loading />` – spinner + "Načítavam…" (role=status). */
@Component({
  selector: 'app-loading',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TPipe],
  host: { class: 'loading', role: 'status' },
  template: `<app-icon name="loader" svgClass="spin" /><span>{{ label() ?? ('states.loading' | t) }}</span>`,
})
export class LoadingStateComponent {
  readonly label = input<string | null>(null)
}

/** `<app-error-state (retry)="reload()" />` – alert with default title/body and optional retry button. */
@Component({
  selector: 'app-error-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NoticeComponent, ButtonComponent, TPipe],
  host: { class: 'state', role: 'alert' },
  template: `
    <app-notice tone="danger"><b>{{ title() ?? ('states.errorTitle' | t) }}</b></app-notice>
    <p class="sm muted">{{ body() ?? ('states.errorBody' | t) }}</p>
    @if (retryable()) {
      <div><button appBtn type="button" (click)="retry.emit()">{{ 'actions.retry' | t }}</button></div>
    }
  `,
})
export class ErrorStateComponent {
  readonly title = input<string | null>(null)
  readonly body = input<string | null>(null)
  readonly retryable = input(true)
  readonly retry = output<void>()
}

/** `<app-empty title="Zatiaľ žiadne výdavky." body="...">optional action</app-empty>` */
@Component({
  selector: 'app-empty',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'state' },
  template: `
    <p class="state-title">{{ title() }}</p>
    @if (body()) {
      <p class="sm muted">{{ body() }}</p>
    }
    <ng-content />
  `,
})
export class EmptyStateComponent {
  readonly title = input.required<string>()
  readonly body = input<string | null>(null)
}

/**
 * `<app-progress [value]="0.42" tone="warn" label="Jedlo: minuté 42 %" />`
 * value is a fraction 0..1 (clamped); fill animates with scaleX after first paint.
 */
@Component({
  selector: 'app-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'bar',
    role: 'progressbar',
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    '[attr.aria-valuenow]': 'pct()',
    '[attr.aria-label]': 'label()',
    '[class.warn]': 'tone() === "warn"',
    '[class.danger]': 'tone() === "danger"',
    style: 'display:block',
  },
  template: `<i [style.--v]="shown() ? clamped() : 0"></i>`,
})
export class ProgressBarComponent {
  readonly value = input.required<number>()
  readonly tone = input<'warn' | 'danger' | null>(null)
  readonly label = input.required<string>()
  protected readonly clamped = computed(() => Math.max(0, Math.min(1, this.value() || 0)))
  protected readonly pct = computed(() => Math.round(this.clamped() * 100))
  protected readonly shown = signal(false)

  constructor() {
    afterNextRender(() => requestAnimationFrame(() => this.shown.set(true)))
  }
}

/** `<app-toggle [(checked)]="on" label="Tmavý režim" />` – role=switch, 60x44. */
@Component({
  selector: 'app-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display:contents' },
  template: `
    <button
      type="button"
      class="toggle"
      role="switch"
      [attr.aria-checked]="checked()"
      [attr.aria-label]="label()"
      [disabled]="disabled()"
      (click)="checked.set(!checked())"
    ></button>
  `,
})
export class ToggleComponent {
  readonly checked = model(false)
  readonly label = input.required<string>()
  readonly disabled = input(false)
}

/** `<app-check [checked]="paid" (checkedChange)="toggle($event)" label="Zaplatené: Mobil" />` – round checkbox, 44x44. */
@Component({
  selector: 'app-check',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { style: 'display:contents' },
  template: `
    <button
      type="button"
      class="check press"
      role="checkbox"
      [attr.aria-checked]="checked()"
      [attr.aria-label]="label()"
      [disabled]="disabled()"
      (click)="checked.set(!checked())"
    >
      <span><app-icon name="check" /></span>
    </button>
  `,
})
export class CheckCircleComponent {
  readonly checked = model(false)
  readonly label = input.required<string>()
  readonly disabled = input(false)
}

export interface SegmentOption<T extends string = string> {
  value: T
  label: string
}

/** `<app-segmented [options]="opts" [(value)]="period" label="Obdobie" />` – pill group with sliding indicator. */
@Component({
  selector: 'app-segmented',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'seg', role: 'group', '[attr.aria-label]': 'label()' },
  template: `
    <span class="ind" [style.width.px]="ind().width" [style.transform]="'translateX(' + ind().left + 'px)'" aria-hidden="true"></span>
    @for (o of options(); track o.value) {
      <button #opt type="button" [attr.aria-pressed]="o.value === value()" (click)="value.set(o.value)">{{ o.label }}</button>
    }
  `,
})
export class SegmentedComponent<T extends string = string> {
  readonly options = input.required<readonly SegmentOption<T>[]>()
  readonly value = model.required<T>()
  readonly label = input.required<string>()
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('opt')
  protected readonly ind = signal({ left: 0, width: 0 })
  private readonly resized = signal(0)

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    const observer = new ResizeObserver(() => this.resized.update((n) => n + 1))
    observer.observe(host)
    inject(DestroyRef).onDestroy(() => observer.disconnect())
    afterRenderEffect({
      read: () => {
        this.resized()
        const index = this.options().findIndex((o) => o.value === this.value())
        const button = this.buttons()[index]?.nativeElement
        if (button) this.ind.set({ left: button.offsetLeft, width: button.offsetWidth })
      },
    })
  }
}
