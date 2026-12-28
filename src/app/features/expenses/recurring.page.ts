import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core'
import type { Cents } from '../../../core/money'
import type { RecurringFrequency } from '../../../core/recurring'
import { materializeRecurring } from '../../../data/materialize'
import type { RecurringRow } from '../../../data/types'
import { newId, nowStamp } from '../../../lib/id'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import {
  ButtonComponent,
  categoryIcon,
  EmptyStateComponent,
  ErrorStateComponent,
  FieldComponent,
  FieldControlDirective,
  IconComponent,
  LoadingStateComponent,
  MoneyInputComponent,
  MoneyPipe,
  NoticeComponent,
  PageHeaderComponent,
  SheetComponent,
  StaggerDirective,
  ToggleComponent,
  TPipe,
} from '../../ui'
import { ChoiceChipsComponent } from './choice-chips.component'
import { fieldErrorText, focusFirstInvalid, injectCategoryOptions } from './expense-tools'
import {
  MAX_DESCRIPTION,
  maxExpenseDate,
  overlappingFixed,
  recurringState,
  resolveOccurrences,
  validateAmount,
  validateRecurring,
  type RecurringDraft,
  type RecurringErrors,
} from './expenseHelpers'

const FREQUENCIES: readonly RecurringFrequency[] = ['weekly', 'monthly', 'yearly']
const FIELD_ORDER = ['amount', 'description', 'categoryId', 'startDate', 'endDate'] as const
const FORM_ID = 'recurring-form'

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageHeaderComponent,
    SheetComponent,
    ButtonComponent,
    IconComponent,
    FieldComponent,
    FieldControlDirective,
    MoneyInputComponent,
    NoticeComponent,
    ToggleComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingStateComponent,
    StaggerDirective,
    ChoiceChipsComponent,
    TPipe,
    MoneyPipe,
  ],
  template: `
    <div>
      <app-page-header [title]="'expenses:recurring.title' | t" back="/expenses" [backLabel]="'expenses:recurring.back' | t" />
      @switch (store.status()) {
        @case ('loading') {
          <app-loading />
        }
        @case ('error') {
          <app-error-state (retry)="store.reload()" />
        }
        @default {
          <div appStagger class="rec">
            <div class="intro">
              <p class="sm muted">{{ 'expenses:recurring.hint' | t }}</p>
              <button appBtn type="button" variant="primary" icon="plus" (click)="openForm(null)">{{ 'expenses:recurring.add' | t }}</button>
            </div>
            @if (rows().length === 0) {
              <app-empty class="card" [title]="'expenses:recurring.empty.title' | t" [body]="'expenses:recurring.empty.hint' | t" />
            } @else {
              <ul class="inner" [attr.aria-label]="'expenses:recurring.listLabel' | t">
                @for (r of rows(); track r.rule.id) {
                  <li class="cv-auto">
                    <button type="button" class="li" (click)="openForm(r.rule)">
                      <span class="ico"><app-icon [name]="r.icon" /></span>
                      <span class="t">
                        <b [class.muted]="!r.rule.active">{{ r.rule.description }}</b>
                        <span>{{ r.meta }}</span>
                        @if (r.overlap) {
                          <span class="warn-note"><app-icon name="triangle-alert" [size]="16" />{{ r.overlap }}</span>
                        }
                      </span>
                      <span class="val">
                        <span class="num amt">{{ r.rule.amountCents | money }}</span>
                        <span class="xs muted num">{{ r.state }}</span>
                      </span>
                    </button>
                  </li>
                }
              </ul>
            }
          </div>
        }
      }

      <app-sheet [open]="open()" [title]="formTitle()" (closeRequest)="close()">
        @for (s of sessions(); track s.id) {
          <form #form [id]="formId" class="xform" novalidate (submit)="submit($event)">
            <app-money-input
              data-field="amount"
              [label]="'expenses:recurring.form.amount' | t"
              placeholder="0,00"
              [(cents)]="amountCents"
              [(invalid)]="amountInvalid"
              [error]="errorText('amount')"
            />
            <div data-field="description">
              <app-field [label]="'expenses:recurring.form.description' | t" [error]="errorText('description')">
                <input
                  appControl
                  name="description"
                  type="text"
                  autocomplete="off"
                  [maxLength]="maxDescription"
                  [placeholder]="'expenses:recurring.form.descriptionPlaceholder' | t"
                  [value]="description()"
                  (input)="description.set($any($event.target).value)"
                />
              </app-field>
            </div>
            @if (overlap(); as o) {
              <app-notice tone="warn">{{ 'expenses:recurring.overlapsFixed' | t: { name: o.name } }}</app-notice>
            }
            <app-choice-chips
              data-field="categoryId"
              [legend]="'expenses:recurring.form.category' | t"
              [options]="categoryOptions()"
              [(value)]="categoryId"
              [error]="errorText('categoryId')"
            />
            <app-choice-chips [legend]="'expenses:recurring.form.frequency' | t" [options]="frequencies()" [(value)]="frequency" />
            <div class="dates">
              <div data-field="startDate">
                <app-field
                  [label]="'expenses:recurring.form.startDate' | t"
                  [hint]="(s.rule ? 'expenses:recurring.form.startHintEdit' : 'expenses:recurring.form.startHint') | t"
                  [error]="errorText('startDate')"
                >
                  <input appControl name="startDate" type="date" [max]="maxDate()" [value]="startDate()" (input)="startDate.set($any($event.target).value)" />
                </app-field>
              </div>
              <div data-field="endDate">
                <app-field [label]="'expenses:recurring.form.endDate' | t" [hint]="'expenses:recurring.form.endHint' | t" [error]="errorText('endDate')">
                  <input
                    appControl
                    name="endDate"
                    type="date"
                    [min]="startDate() || null"
                    [value]="endDate()"
                    (input)="endDate.set($any($event.target).value)"
                  />
                </app-field>
              </div>
            </div>
            <div>
              <div class="toggle-row">
                <span class="strong" aria-hidden="true">{{ 'expenses:recurring.form.active' | t }}</span>
                <app-toggle [label]="'expenses:recurring.form.active' | t" [(checked)]="active" />
              </div>
              <p class="sm muted">{{ 'expenses:recurring.form.activeHint' | t }}</p>
            </div>
            @if (saveError()) {
              <div role="alert"><app-notice tone="danger">{{ 'common:states.saveError' | t }}</app-notice></div>
            }
            @if (s.rule) {
              <div class="danger-zone">
                @if (confirmDelete()) {
                  <p class="sm" role="alert">{{ 'expenses:recurring.form.deleteConfirm' | t }}</p>
                  <div class="row-btns">
                    <button
                      appBtn
                      type="button"
                      variant="danger"
                      size="sm"
                      icon="trash"
                      [loading]="busy() === 'delete'"
                      [disabled]="busy() === 'save'"
                      (click)="remove()"
                    >
                      {{ 'expenses:recurring.form.deleteYes' | t }}
                    </button>
                    <button appBtn type="button" size="sm" [disabled]="busy() !== null" (click)="confirmDelete.set(false)">
                      {{ 'expenses:recurring.form.deleteNo' | t }}
                    </button>
                  </div>
                } @else {
                  <button appBtn type="button" variant="ghost" size="sm" icon="trash" class="del" [disabled]="busy() !== null" (click)="confirmDelete.set(true)">
                    {{ 'expenses:recurring.form.delete' | t }}
                  </button>
                }
              </div>
            }
          </form>
        }
        <div sheet-actions>
          <button appBtn type="button" variant="ghost" [disabled]="busy() !== null" (click)="close()">{{ 'actions.cancel' | t }}</button>
          <button appBtn type="submit" variant="primary" [attr.form]="formId" [loading]="busy() === 'save'" [disabled]="busy() === 'delete'">
            {{ submitLabel() }}
          </button>
        </div>
      </app-sheet>
    </div>
  `,
  styles: `
    .rec {
      display: grid;
      gap: 16px;
    }
    .intro {
      display: grid;
      gap: 14px;
      justify-items: start;
      max-width: 60ch;
      padding: 0 4px;
    }
    ul.inner {
      list-style: none;
      padding: 0;
    }
    .inner > li + li {
      border-top: 1px solid var(--line);
    }
    .li .t span.warn-note {
      display: flex;
      gap: 6px;
      align-items: flex-start;
      margin-top: 4px;
      white-space: normal;
      color: var(--warn);
      font-size: var(--fs-sm);
    }
    .li .val {
      display: grid;
      justify-items: end;
      gap: 2px;
    }
    .xform {
      display: grid;
      gap: 18px;
      padding-top: 8px;
    }
    .dates {
      display: grid;
      gap: 18px;
    }
    @media (min-width: 480px) {
      .dates {
        grid-template-columns: 1fr 1fr;
        align-items: start;
      }
    }
    .toggle-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .danger-zone {
      display: grid;
      gap: 10px;
      padding-top: 14px;
      border-top: 1px solid var(--line);
    }
    .row-btns {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .del {
      justify-self: start;
      color: var(--danger);
    }
  `,
})
export default class RecurringPage {
  protected readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  private readonly options = injectCategoryOptions()
  protected readonly categoryOptions = computed(() => this.options().map(({ value, label }) => ({ value, label })))
  protected readonly frequencies = computed(() => FREQUENCIES.map((value) => ({ value, label: this.i18n.t(`common:frequency.${value}`) })))
  private readonly form = viewChild<ElementRef<HTMLFormElement>>('form')

  protected readonly rows = computed(() => {
    const data = this.store.data()
    const f = this.i18n.format()
    const categories = new Map(data.categories.map((c) => [c.id, c]))
    return [...data.recurring_payments]
      .sort((a, b) => Number(b.active) - Number(a.active) || a.description.localeCompare(b.description, f.locale))
      .map((rule) => {
        const state = recurringState(rule)
        const overlap = rule.active ? overlappingFixed(rule, data.fixed_expenses) : undefined
        return {
          rule,
          icon: categoryIcon(categories.get(rule.categoryId)?.key),
          meta: `${this.i18n.categoryName(data.categories, rule.categoryId)} · ${this.i18n.t(`common:frequency.${rule.frequency}`)}`,
          state: state.kind === 'next' ? this.i18n.t('expenses:recurring.next', { date: f.date(state.date) }) : this.i18n.t(`expenses:recurring.${state.kind}`),
          overlap: overlap ? this.i18n.t('expenses:recurring.overlapsFixed', { name: overlap.name }) : null,
        }
      })
  })

  protected readonly formId = FORM_ID
  protected readonly maxDescription = MAX_DESCRIPTION
  protected readonly open = signal(false)
  private sessionId = 0
  private readonly session = signal<{ id: number; rule: RecurringRow | null } | null>(null)
  protected readonly sessions = computed(() => {
    const s = this.session()
    return s ? [s] : []
  })

  protected readonly amountCents = signal<Cents | null>(null)
  protected readonly amountInvalid = signal(false)
  protected readonly description = signal('')
  protected readonly categoryId = signal<string | null>(null)
  protected readonly frequency = signal<RecurringFrequency | null>('monthly')
  protected readonly startDate = signal('')
  protected readonly endDate = signal('')
  protected readonly active = signal(true)
  private readonly submitted = signal(false)
  protected readonly busy = signal<'save' | 'delete' | null>(null)
  protected readonly saveError = signal(false)
  protected readonly confirmDelete = signal(false)

  protected readonly formTitle = computed(() =>
    this.i18n.t(this.session()?.rule ? 'expenses:recurring.form.editTitle' : 'expenses:recurring.form.addTitle'),
  )
  protected readonly submitLabel = computed(() =>
    this.i18n.t(
      this.busy() === 'save'
        ? 'common:states.saving'
        : this.session()?.rule
          ? 'expenses:recurring.form.submitEdit'
          : 'expenses:recurring.form.submitAdd',
    ),
  )
  protected readonly maxDate = computed(() => maxExpenseDate(this.store.today()))

  private readonly draft = computed<RecurringDraft>(() => {
    const cents = this.amountCents()
    return {
      amount: cents !== null ? this.i18n.format().amountInput(cents) : this.amountInvalid() ? '?' : '',
      description: this.description(),
      categoryId: this.categoryId() ?? '',
      frequency: this.frequency() ?? 'monthly',
      startDate: this.startDate(),
      endDate: this.endDate(),
      active: this.active(),
    }
  })
  private readonly errors = computed<RecurringErrors>(() => validateRecurring(this.draft(), this.store.today()))
  protected readonly overlap = computed(() => {
    const cents = validateAmount(this.draft().amount).cents
    return cents === undefined ? undefined : overlappingFixed({ description: this.description(), amountCents: cents }, this.store.data().fixed_expenses)
  })

  protected openForm(rule: RecurringRow | null): void {
    this.amountCents.set(rule?.amountCents ?? null)
    this.amountInvalid.set(false)
    this.description.set(rule?.description ?? '')
    this.categoryId.set(rule?.categoryId ?? null)
    this.frequency.set(rule?.frequency ?? 'monthly')
    this.startDate.set(rule?.startDate ?? this.store.today())
    this.endDate.set(rule?.endDate ?? '')
    this.active.set(rule?.active ?? true)
    this.submitted.set(false)
    this.busy.set(null)
    this.saveError.set(false)
    this.confirmDelete.set(false)
    this.session.set({ id: ++this.sessionId, rule })
    this.open.set(true)
  }

  protected close(): void {
    this.open.set(false)
  }

  protected errorText(field: keyof RecurringErrors): string | null {
    return this.submitted() ? fieldErrorText(this.i18n, this.errors()[field]) : null
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault()
    if (this.busy()) return
    this.submitted.set(true)
    this.saveError.set(false)
    const draft = this.draft()
    const errors = this.errors()
    const amount = validateAmount(draft.amount)
    if (FIELD_ORDER.some((k) => errors[k]) || amount.cents === undefined) {
      focusFirstInvalid(this.form()?.nativeElement, FIELD_ORDER, errors)
      return
    }
    const rule = this.session()?.rule ?? null
    const today = this.store.today()
    const data = this.store.data()
    const base = {
      id: rule?.id ?? newId(),
      amountCents: amount.cents,
      description: draft.description.trim(),
      categoryId: draft.categoryId,
      frequency: draft.frequency,
      startDate: draft.startDate,
      endDate: draft.endDate || null,
      active: draft.active,
    }
    const next: RecurringRow = { ...base, occurrences: resolveOccurrences(rule, base, today), updatedAt: nowStamp() }
    const due = materializeRecurring({ recurring_payments: [next], expenses: data.expenses }, today, nowStamp())
    this.busy.set('save')
    try {
      if (due.expenses.length) await this.store.save('expenses', due.expenses)
      await this.store.save('recurring_payments', due.recurring[0] ?? next)
      this.busy.set(null)
      this.close()
    } catch {
      this.saveError.set(true)
      this.busy.set(null)
    }
  }

  protected async remove(): Promise<void> {
    const rule = this.session()?.rule
    if (!rule) return
    this.busy.set('delete')
    this.saveError.set(false)
    try {
      await this.store.remove('recurring_payments', rule.id)
      this.busy.set(null)
      this.close()
    } catch {
      this.saveError.set(true)
      this.busy.set(null)
    }
  }
}
