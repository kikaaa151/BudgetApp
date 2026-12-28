import { NgTemplateOutlet } from '@angular/common'
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  model,
  output,
  Pipe,
  signal,
  TemplateRef,
  type OnInit,
  type OutputEmitterRef,
  type PipeTransform,
  type Signal,
  type WritableSignal,
} from '@angular/core'
import { I18n } from '../../services/i18n.service'
import { ButtonComponent } from '../../ui/button.component'
import { NoticeComponent } from '../../ui/feedback.components'
import { FieldComponent, FieldControlDirective } from '../../ui/form.components'
import { IconComponent } from '../../ui/icon.component'
import { TPipe } from '../../ui/pipes'
import { MAX_NAME_LENGTH, type ValidationError } from './forms'

const COMMON_ERRORS: Partial<Record<ValidationError, string>> = {
  required: 'common:validation.required',
  tooLong: 'common:validation.tooLong',
  amount: 'common:validation.amount',
  amountPositive: 'common:validation.amountPositive',
  amountTooLarge: 'common:validation.amountTooLarge',
  date: 'common:validation.date',
}

export function validationText(i18n: I18n, error: ValidationError | null | undefined): string | null {
  return error ? i18n.t(COMMON_ERRORS[error] ?? `budget:validation.${error}`, { max: MAX_NAME_LENGTH }) : null
}

/** `{{ form.errors().name | verr }}` – validation error code to text (null when no error). */
@Pipe({ name: 'verr', pure: false })
export class ValidationErrorPipe implements PipeTransform {
  private readonly i18n = inject(I18n)
  transform(error: ValidationError | null | undefined): string | null {
    return validationText(this.i18n, error)
  }
}

export type FormErrors<F> = Partial<Record<keyof F, ValidationError>>

/** String-valued form state with per-field errors, dirty tracking and a busy/failed wrapper for saves. */
export class FormModel<F extends Record<string, string>> {
  readonly values: WritableSignal<F>
  readonly errors = signal<FormErrors<F>>({})
  readonly busy = signal(false)
  readonly failed = signal(false)
  readonly dirty: Signal<boolean>

  constructor(initial: F) {
    this.values = signal(initial)
    this.dirty = computed(() => {
      const v = this.values()
      return (Object.keys(initial) as (keyof F)[]).some((k) => v[k] !== initial[k])
    })
  }

  set<K extends keyof F>(key: K, value: F[K]): void {
    this.values.update((v) => ({ ...v, [key]: value }))
    this.errors.update((e) => ({ ...e, [key]: undefined }))
  }

  async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true)
    this.failed.set(false)
    try {
      await action()
    } catch {
      this.failed.set(true)
    } finally {
      this.busy.set(false)
    }
  }
}

/** Reports `form.dirty()` through an output; call from ngOnInit (forms are built from inputs). */
export function emitDirty(injector: Injector, form: { dirty: Signal<boolean> }, out: OutputEmitterRef<boolean>): void {
  effect(() => out.emit(form.dirty()), { injector })
}

export const inputValue = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value

/** Text amount field ("12,40", "-120") with € suffix; validation stays with the caller (forms.ts). */
@Component({
  selector: 'app-money-field',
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
        [attr.name]="name()"
        [attr.placeholder]="placeholder()"
        [value]="value()"
        (input)="value.set($any($event.target).value)"
      />
    </app-field>
  `,
})
export class MoneyFieldComponent {
  readonly label = input.required<string>()
  readonly hint = input<string | null>(null)
  readonly error = input<string | null>(null)
  readonly placeholder = input<string | null>(null)
  readonly name = input<string | null>(null)
  readonly value = model('')
}

export interface ChoiceOption<T extends string = string> {
  value: T
  label: string
  note?: string | null
  amount?: string | null
}

/** Radio group drawn as pill rows (role=radiogroup); arrow keys move the selection. */
@Component({
  selector: 'app-choice-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'choice-list', role: 'radiogroup', '[attr.aria-label]': 'label()' },
  template: `
    @for (o of options(); track o.value; let i = $index) {
      <button
        type="button"
        role="radio"
        class="opt press"
        [attr.aria-checked]="o.value === value()"
        [attr.tabindex]="o.value === value() ? 0 : -1"
        (click)="value.set(o.value)"
        (keydown)="onKey($event, i)"
      >
        <span class="dot" aria-hidden="true"><app-icon name="check" [size]="14" /></span>
        <span class="lbl">
          {{ o.label }}
          @if (o.note) {
            <span class="muted"> · {{ o.note }}</span>
          }
        </span>
        @if (o.amount) {
          <span class="num">{{ o.amount }}</span>
        }
      </button>
    }
  `,
  styles: `
    :host { display: grid; gap: 8px; }
    .opt { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 8px 16px 8px 10px; border-radius: var(--r-pill);
      background: var(--surface); border: 1px solid var(--line); text-align: left; font-weight: 600; font-size: var(--fs-sm);
      transition: background-color var(--t-med), border-color var(--t-med), transform var(--t-fast) var(--ease-out); }
    .opt[aria-checked='true'] { border-color: var(--acc-ink); background: color-mix(in oklab, var(--acc) 14%, transparent); }
    .dot { width: 24px; height: 24px; border-radius: 50%; border: 2px solid var(--muted); display: grid; place-items: center; color: var(--on-acc); flex: none; }
    .dot :is(svg) { opacity: 0; transition: opacity var(--t-fast); }
    .opt[aria-checked='true'] .dot { background: var(--acc); border-color: var(--acc); }
    .opt[aria-checked='true'] .dot :is(svg) { opacity: 1; }
    .lbl { flex: 1; min-width: 0; }
    .lbl .muted { font-weight: 400; }
  `,
})
export class ChoiceListComponent<T extends string = string> {
  readonly options = input.required<readonly ChoiceOption<T>[]>()
  readonly value = model.required<T>()
  readonly label = input.required<string>()
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)

  protected onKey(event: KeyboardEvent, index: number): void {
    const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const options = this.options()
    const next = (index + step + options.length) % options.length
    this.value.set(options[next]!.value)
    this.host.nativeElement.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus()
  }
}

/** Range slider with visible value and min/max captions. */
@Component({
  selector: 'app-range-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'range-field' },
  template: `
    <div class="top">
      <label [attr.for]="id">{{ label() }}</label>
      <output class="num" [attr.for]="id" aria-hidden="true">{{ display() ?? valueText() }}</output>
    </div>
    <input
      type="range"
      [id]="id"
      [min]="min()"
      [max]="max()"
      [step]="step()"
      [value]="value()"
      [attr.aria-valuetext]="valueText()"
      [style.--fill]="fill()"
      (input)="value.set(+$any($event.target).value)"
    />
    <div class="ends xs muted" aria-hidden="true"><span>{{ minLabel() }}</span><span>{{ maxLabel() }}</span></div>
  `,
  styles: `
    :host { display: grid; gap: 10px; }
    .top { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
    label { font-size: var(--fs-sm); font-weight: 600; }
    output { font-size: var(--fs-xl); font-weight: 300; line-height: 1; }
    input { -webkit-appearance: none; appearance: none; width: 100%; height: 44px; background: none; cursor: pointer; }
    input::-webkit-slider-runnable-track { height: 10px; border-radius: 999px;
      background: linear-gradient(90deg, var(--acc) calc(var(--fill) * 100%), transparent 0),
        repeating-linear-gradient(135deg, var(--hatch) 0 2px, transparent 2px 7px), var(--track); }
    input::-moz-range-track { height: 10px; border-radius: 999px; background: var(--track); }
    input::-moz-range-progress { height: 10px; border-radius: 999px; background: var(--acc); }
    input::-webkit-slider-thumb { -webkit-appearance: none; width: 28px; height: 28px; margin-top: -9px; border-radius: 50%;
      background: var(--text); border: 4px solid var(--acc); transition: transform var(--t-fast) var(--ease-spring); }
    input::-moz-range-thumb { width: 22px; height: 22px; border-radius: 50%; background: var(--text); border: 4px solid var(--acc); }
    input:active::-webkit-slider-thumb { transform: scale(1.12); }
    input:focus-visible { outline: 2px solid var(--acc-ink); outline-offset: 4px; border-radius: 999px; }
    .ends { display: flex; justify-content: space-between; }
  `,
})
export class RangeFieldComponent {
  readonly label = input.required<string>()
  readonly min = input.required<number>()
  readonly max = input.required<number>()
  readonly step = input(1)
  readonly valueText = input.required<string>()
  readonly display = input<string | null>(null)
  readonly minLabel = input('')
  readonly maxLabel = input('')
  readonly value = model.required<number>()
  protected readonly id = `range-${Math.random().toString(36).slice(2, 8)}`
  protected readonly fill = computed(() => (this.value() - this.min()) / (this.max() - this.min() || 1))
}

/** Inline add / edit form used inside the list editors. */
@Component({
  selector: 'app-entry-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonComponent, NoticeComponent, TPipe],
  template: `
    <form novalidate class="stack" (submit)="$event.preventDefault(); submitted.emit()">
      <p class="strong">{{ title() }}</p>
      <ng-content />
      @if (failed()) {
        <app-notice tone="danger" role="alert">{{ 'states.saveError' | t }}</app-notice>
      }
      <div class="actions">
        <button appBtn type="submit" variant="primary" size="sm" [loading]="busy()">{{ submitLabel() }}</button>
        <button appBtn type="button" variant="ghost" size="sm" [disabled]="busy()" (click)="cancelled.emit()">{{ 'actions.cancel' | t }}</button>
        @if (deletable()) {
          <button appBtn type="button" variant="danger" size="sm" icon="trash" class="del" [disabled]="busy() || deleteDisabled()" (click)="deleted.emit()">
            {{ 'actions.delete' | t }}
          </button>
        }
      </div>
    </form>
  `,
  styles: `
    .actions { display: flex; flex-wrap: wrap; gap: 8px; padding-top: 4px; }
    .del { margin-left: auto; }
  `,
})
export class EntryFormComponent {
  readonly title = input.required<string>()
  readonly submitLabel = input.required<string>()
  readonly busy = input(false)
  readonly failed = input(false)
  readonly deletable = input(false)
  readonly deleteDisabled = input(false)
  readonly submitted = output<void>()
  readonly cancelled = output<void>()
  readonly deleted = output<void>()
}

export interface RowView {
  title: string
  meta?: string | null
  amount?: string | null
}

/** What a form template receives: `close()` when done, `dirty(true|false)` while editing. */
export interface FormSlot {
  close: () => void
  dirty: (dirty: boolean) => void
}

export interface FormContext<T> {
  $implicit: T | null
  slot: FormSlot
}

const NEW = '\u0000new'

/**
 * List of rows that open an inline form. The form comes from a projected template:
 * `<ng-template let-item let-slot="slot"><app-x-form [item]="item" (done)="slot.close()" (dirtyChange)="slot.dirty($event)" /></ng-template>`
 */
@Component({
  selector: 'app-list-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, ButtonComponent, IconComponent, TPipe],
  host: { style: 'display:block' },
  template: `
    @if (!items().length && editing() !== NEW && empty()) {
      <p class="sm muted empty">{{ empty() }}</p>
    }
    @if (items().length) {
      <div class="inner">
        @if (header(); as h) {
          <div class="head xs muted" aria-hidden="true"><span>{{ h.name }}</span><span>{{ h.amount }}</span></div>
        }
        <ul [attr.aria-label]="listLabel()">
          @for (item of items(); track item.id) {
            @if (editing() === item.id) {
              <li class="editing pad">
                <ng-container *ngTemplateOutlet="form(); context: context()" />
              </li>
            } @else {
              @let r = row()(item);
              <li>
                <button type="button" class="li" (click)="edit(item.id)">
                  <span class="t">
                    <b>{{ r.title }}</b>
                    @if (r.meta) {
                      <span>{{ r.meta }}</span>
                    }
                  </span>
                  @if (r.amount) {
                    <span class="val num amt">{{ r.amount }}</span>
                  }
                  <app-icon name="pencil" [size]="16" class="muted" />
                  <span class="sr-only">{{ 'actions.edit' | t }}</span>
                </button>
              </li>
            }
          }
        </ul>
        @if (footer(); as f) {
          <div class="foot"><span>{{ f.label }}</span><span class="num">{{ f.amount }}</span></div>
        }
      </div>
    }
    @if (editing() === NEW) {
      <div class="card editing new" [class.mt]="items().length">
        <ng-container *ngTemplateOutlet="form(); context: context()" />
      </div>
    } @else if (canAdd()) {
      <button appBtn type="button" icon="plus" class="add" [class.mt]="items().length || empty()" (click)="edit(NEW)">{{ addLabel() }}</button>
    }
  `,
  styles: `
    ul > li + li { border-top: 1px solid var(--line); }
    .li .t b { white-space: normal; overflow-wrap: anywhere; }
    .li .t span { white-space: normal; }
    .head, .foot { display: flex; justify-content: space-between; gap: 12px; padding: 10px 16px; }
    .head { border-bottom: 1px solid var(--line); padding-right: 44px; }
    .foot { border-top: 1px solid var(--line-strong); font-weight: 700; padding: 14px 44px 14px 16px; }
    .editing { animation: open var(--t-med) var(--ease-out); }
    .mt { margin-top: 12px; }
    .empty { padding: 0 4px; }
    @keyframes open { from { opacity: 0; transform: translateY(6px); } }
  `,
})
export class ListEditorComponent<T extends { id: string }> implements OnInit {
  readonly items = input.required<readonly T[]>()
  readonly row = input.required<(item: T) => RowView>()
  readonly listLabel = input.required<string>()
  readonly addLabel = input.required<string>()
  readonly empty = input<string | null>(null)
  readonly header = input<{ name: string; amount: string } | null>(null)
  readonly footer = input<{ label: string; amount: string } | null>(null)
  readonly canAdd = input(true)
  readonly openAddWhenEmpty = input(false)
  /** True while a form is open with unsaved changes. */
  readonly draftChange = output<boolean>()

  protected readonly NEW = NEW
  protected readonly form = contentChild.required<TemplateRef<FormContext<T>>>(TemplateRef)
  protected readonly editing = signal<string | null>(null)
  private readonly dirty = signal(false)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly injector = inject(Injector)
  private readonly slot: FormSlot = { close: () => this.close(), dirty: (d) => this.dirty.set(d) }
  private readonly editingItem = computed(
    () => {
      const id = this.editing()
      return id === null || id === NEW ? null : (this.items().find((i) => i.id === id) ?? null)
    },
    { equal: (a, b) => a?.id === b?.id },
  )
  protected readonly context = computed<FormContext<T>>(() => ({ $implicit: this.editingItem(), slot: this.slot }))

  constructor() {
    effect(() => this.draftChange.emit(this.editing() !== null && this.dirty()))
  }

  ngOnInit(): void {
    if (this.openAddWhenEmpty() && this.items().length === 0) this.editing.set(NEW)
  }

  protected edit(id: string): void {
    this.dirty.set(false)
    this.editing.set(id)
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLElement>('.editing input:not([type=hidden]), .editing select, .editing [role=radio][aria-checked=true]')
          ?.focus(),
      { injector: this.injector },
    )
  }

  private close(): void {
    const id = this.editing()
    this.dirty.set(false)
    this.editing.set(null)
    afterNextRender(
      () => {
        const rows = this.host.nativeElement.querySelectorAll<HTMLElement>('button.li, .add')
        const index = this.items().findIndex((i) => i.id === id)
        ;(rows[index] ?? this.host.nativeElement.querySelector<HTMLElement>('.add'))?.focus({ preventScroll: true })
      },
      { injector: this.injector },
    )
  }
}

export const EDITOR_KIT = [
  ListEditorComponent,
  EntryFormComponent,
  MoneyFieldComponent,
  ValidationErrorPipe,
  FieldComponent,
  FieldControlDirective,
  TPipe,
] as const
