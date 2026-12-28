import { ChangeDetectionStrategy, Component, computed, Directive, effect, ElementRef, inject, input, model, output, signal } from '@angular/core'
import { parseAmount, type Cents } from '../../core/money'
import type { Language } from '../../data/types'
import { I18n } from '../services/i18n.service'
import { IconComponent } from './icon.component'
import { uid } from './layout.components'
import { TPipe } from './pipes'

/**
 * Labelled form field. Put a native control with `appControl` inside:
 * `<app-field label="Popis" hint="..." [error]="err()" suffix="€"><input appControl [value]="v()" (input)="..." /></app-field>`
 * Works for input (text/number/date), select and textarea. The control gets id, aria-describedby and aria-invalid.
 */
@Component({
  selector: 'app-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'field' },
  template: `
    <label [attr.for]="id">{{ label() }}</label>
    <div class="in" [class.invalid]="!!error()">
      @if (prefix()) {
        <span class="affix" aria-hidden="true">{{ prefix() }}</span>
      }
      <ng-content />
      @if (suffix()) {
        <span class="affix" aria-hidden="true">{{ suffix() }}</span>
      }
      @if (select()) {
        <app-icon name="chevron-down" class="affix" />
      }
    </div>
    @if (error()) {
      <p class="err" [id]="id + '-error'" role="alert"><app-icon name="circle-alert" /><span>{{ error() }}</span></p>
    } @else if (hint()) {
      <p class="hint" [id]="id + '-hint'">{{ hint() }}</p>
    }
  `,
})
export class FieldComponent {
  readonly label = input.required<string>()
  readonly hint = input<string | null>(null)
  readonly error = input<string | null>(null)
  readonly prefix = input<string | null>(null)
  readonly suffix = input<string | null>(null)
  /** Shows a chevron; set automatically when the control is a <select>. */
  readonly select = signal(false)
  readonly id = uid('f')
  readonly describedBy = computed(() => (this.error() ? `${this.id}-error` : this.hint() ? `${this.id}-hint` : null))
}

/** Marks the native control inside `app-field` (wires id / aria attributes). */
@Directive({
  selector: 'input[appControl], select[appControl], textarea[appControl]',
  host: {
    '[id]': 'field.id',
    '[attr.aria-describedby]': 'field.describedBy()',
    '[attr.aria-invalid]': 'field.error() ? "true" : null',
  },
})
export class FieldControlDirective {
  protected readonly field = inject(FieldComponent)

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef)
    if (el.nativeElement.tagName === 'SELECT') this.field.select.set(true)
  }
}

/**
 * `<app-money-input label="Suma" [(cents)]="amount" [error]="err()" />` – text input with "€" suffix,
 * inputmode=decimal, parses Slovak formats ("12,40", "1 200", "12.4") to cents via core/money parseAmount.
 * `cents` is null while the text is empty or invalid; `invalid` tells which.
 */
@Component({
  selector: 'app-money-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FieldComponent, FieldControlDirective],
  host: { style: 'display:block' },
  template: `
    <app-field [label]="label()" [hint]="hint()" [error]="error()" suffix="€">
      <input
        appControl
        type="text"
        inputmode="decimal"
        autocomplete="off"
        class="num"
        [class.amount-in]="large()"
        [value]="text()"
        [attr.placeholder]="placeholder()"
        (input)="onInput($any($event.target).value)"
        (blur)="onBlur()"
      />
    </app-field>
  `,
})
export class MoneyInputComponent {
  readonly label = input.required<string>()
  readonly hint = input<string | null>(null)
  readonly error = input<string | null>(null)
  readonly placeholder = input<string | null>(null)
  readonly large = input(false)
  readonly cents = model<Cents | null>(null)
  readonly invalid = model(false)

  private readonly i18n = inject(I18n)
  protected readonly text = signal('')
  private lastEmitted: Cents | null | undefined = undefined

  constructor() {
    effect(() => {
      const cents = this.cents()
      if (cents === this.lastEmitted) return
      this.text.set(cents === null ? '' : this.i18n.format().amountInput(cents))
    })
  }

  protected onInput(value: string): void {
    this.text.set(value)
    const parsed = value.trim() ? parseAmount(value) : null
    this.invalid.set(value.trim() !== '' && parsed === null)
    this.lastEmitted = parsed
    this.cents.set(parsed)
  }

  protected onBlur(): void {
    const cents = this.cents()
    if (cents !== null) {
      this.lastEmitted = undefined
      this.text.set(this.i18n.format().amountInput(cents))
    }
  }
}

/** `<app-language-select (changed)="saveProfile($event)" />` – language picker bound to the I18n service. */
@Component({
  selector: 'app-language-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FieldComponent, FieldControlDirective, TPipe],
  host: { style: 'display:block' },
  template: `
    <app-field [label]="'start.language' | t">
      <select appControl [value]="i18n.lang()" (change)="pick($any($event.target).value)">
        @for (l of i18n.languages; track l) {
          <option [value]="l" [selected]="l === i18n.lang()">{{ 'languages.' + l | t }}</option>
        }
      </select>
    </app-field>
  `,
})
export class LanguageSelectComponent {
  protected readonly i18n = inject(I18n)
  readonly changed = output<Language>()

  protected pick(lng: Language): void {
    this.i18n.setLanguage(lng)
    this.changed.emit(lng)
  }
}
