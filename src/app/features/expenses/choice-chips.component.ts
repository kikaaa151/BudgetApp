import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, model } from '@angular/core'
import { IconComponent, uid, type IconName } from '../../ui'

export interface Choice<T extends string = string> {
  value: T
  label: string
  icon?: IconName
}

/**
 * Pill radio group (category / frequency picker): role=radiogroup, roving tabindex, arrow keys move and select.
 * `<app-choice-chips legend="Kategória" [options]="opts" [(value)]="id" [error]="err" />`
 */
@Component({
  selector: 'app-choice-chips',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'field', style: 'display:grid' },
  template: `
    <span class="lbl" [id]="id">{{ legend() }}</span>
    <div
      class="cats"
      role="radiogroup"
      [attr.aria-labelledby]="id"
      [attr.aria-describedby]="error() ? id + '-error' : null"
      [attr.aria-invalid]="error() ? 'true' : null"
      (keydown)="onKey($event)"
    >
      @for (o of options(); track o.value; let i = $index) {
        <button
          type="button"
          role="radio"
          class="press"
          [attr.aria-checked]="o.value === value()"
          [attr.tabindex]="i === focusIndex() ? 0 : -1"
          [attr.data-value]="o.value"
          (click)="value.set(o.value)"
        >
          @if (o.icon) {
            <app-icon [name]="o.icon" [size]="16" />
          }
          {{ o.label }}
        </button>
      }
    </div>
    @if (error()) {
      <p class="err" [id]="id + '-error'" role="alert"><app-icon name="circle-alert" /><span>{{ error() }}</span></p>
    }
  `,
  styles: `
    .cats button {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
  `,
})
export class ChoiceChipsComponent<T extends string = string> {
  readonly legend = input.required<string>()
  readonly options = input.required<readonly Choice<T>[]>()
  readonly value = model<T | null>(null)
  readonly error = input<string | null>(null)

  protected readonly id = uid('choice')
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  protected readonly focusIndex = computed(() => Math.max(0, this.options().findIndex((o) => o.value === this.value())))

  protected onKey(event: KeyboardEvent): void {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    const options = this.options()
    if (!step || !options.length) return
    event.preventDefault()
    const current = options.findIndex((o) => o.value === this.value())
    const next = options[(Math.max(0, current) + (current < 0 ? 0 : step) + options.length) % options.length]!
    this.value.set(next.value)
    queueMicrotask(() => this.host.querySelector<HTMLElement>(`[role="radio"][data-value="${CSS.escape(next.value)}"]`)?.focus())
  }
}
