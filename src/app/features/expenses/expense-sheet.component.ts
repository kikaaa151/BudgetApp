import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, signal, untracked, viewChild } from '@angular/core'
import type { Classification } from '../../../ai/classifier'
import type { Cents } from '../../../core/money'
import { balanceLink, defaultAccount, isSpendable } from '../../../data/accounts'
import type { ExpenseRow } from '../../../data/types'
import { newId, nowStamp } from '../../../lib/id'
import { DataStore } from '../../services/data-store'
import { ExpenseSheetService } from '../../services/expense-sheet.service'
import { I18n } from '../../services/i18n.service'
import {
  ButtonComponent,
  FieldComponent,
  FieldControlDirective,
  MoneyInputComponent,
  NoticeComponent,
  SheetComponent,
  TPipe,
} from '../../ui'
import { ChoiceChipsComponent } from './choice-chips.component'
import { fieldErrorText, focusFirstInvalid, injectCategoryOptions, injectClassifier } from './expense-tools'
import { MAX_DESCRIPTION, maxExpenseDate, validateExpense, type ExpenseDraft } from './expenseHelpers'

const FORM_ID = 'expense-form'
const DEBOUNCE_MS = 250
const FIELD_ORDER: readonly (keyof ExpenseDraft)[] = ['amount', 'description', 'categoryId', 'date']

/** Add / edit expense sheet, mounted once by the shell and driven by ExpenseSheetService. */
@Component({
  selector: 'app-expense-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    SheetComponent,
    ButtonComponent,
    FieldComponent,
    FieldControlDirective,
    MoneyInputComponent,
    NoticeComponent,
    ChoiceChipsComponent,
    TPipe,
  ],
  template: `
    <app-sheet [open]="sheet.isOpen()" [title]="title()" (closeRequest)="close()">
      @for (s of sessions(); track s.id) {
        <form #form [id]="formId" class="xform" novalidate (submit)="submit($event)">
          @if (s.expense?.source === 'recurring') {
            <app-notice tone="info">{{ 'expenses:form.fromRecurring' | t }}</app-notice>
          }
          <app-money-input
            data-field="amount"
            [label]="'expenses:form.amount' | t"
            placeholder="0,00"
            [large]="true"
            [(cents)]="amountCents"
            [(invalid)]="amountInvalid"
            [error]="errorText('amount')"
          />
          <div data-field="description">
            <app-field [label]="'expenses:form.description' | t" [error]="errorText('description')">
              <input
                appControl
                name="description"
                type="text"
                autocomplete="off"
                [maxLength]="maxDescription"
                [placeholder]="'expenses:form.descriptionPlaceholder' | t"
                [value]="description()"
                (input)="description.set($any($event.target).value)"
              />
            </app-field>
            <div aria-live="polite">
              @if (suggestion(); as sug) {
                <p class="suggest" data-testid="category-suggestion">
                  {{ 'expenses:form.suggested' | t }} <b>{{ categoryName(sug.categoryId) }}</b>
                  {{ 'expenses:form.confidence' | t: { pct: confidencePct(sug) } }}
                </p>
              }
            </div>
            @if (showQuestion()) {
              <div class="ask">
                <p class="sm strong" [id]="formId + '-question'">{{ 'expenses:form.confirmQuestion' | t: { options: choicesText() } }}</p>
                <div class="cats" role="group" [attr.aria-labelledby]="formId + '-question'">
                  @for (id of choices(); track id) {
                    <button type="button" class="press" [attr.aria-pressed]="confirmed() && categoryId() === id" (click)="pick(id, true)">
                      {{ categoryName(id) }}
                    </button>
                  }
                </div>
                @if (!confirmed()) {
                  <p class="sm muted">{{ 'expenses:form.pickHint' | t }}</p>
                }
              </div>
            }
          </div>
          <app-choice-chips
            data-field="categoryId"
            [legend]="'expenses:form.category' | t"
            [options]="categoryOptions()"
            [value]="categoryId()"
            (valueChange)="pick($event)"
            [error]="errorText('categoryId')"
          />
          <div class="pair" [class.two]="accounts().length > 1">
            <div data-field="date">
              <app-field [label]="'expenses:form.date' | t" [error]="errorText('date')">
                <input appControl name="date" type="date" [max]="maxDate()" [value]="date()" (input)="date.set($any($event.target).value)" />
              </app-field>
            </div>
            @if (accounts().length > 1) {
              <app-field [label]="'expenses:form.account' | t">
                <select appControl name="account" (change)="accountId.set($any($event.target).value)">
                  @for (a of accounts(); track a.id) {
                    <option [value]="a.id" [selected]="a.id === accountId()">{{ a.name }}</option>
                  }
                </select>
              </app-field>
            }
          </div>
          @if (saveError()) {
            <div role="alert"><app-notice tone="danger">{{ 'common:states.saveError' | t }}</app-notice></div>
          }
          @if (s.expense) {
            <div class="danger-zone">
              @if (confirmDelete()) {
                <p class="sm" role="alert">{{ 'expenses:form.deleteConfirm' | t }}</p>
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
                    {{ 'expenses:form.deleteYes' | t }}
                  </button>
                  <button appBtn type="button" size="sm" [disabled]="busy() !== null" (click)="confirmDelete.set(false)">
                    {{ 'expenses:form.deleteNo' | t }}
                  </button>
                </div>
              } @else {
                <button appBtn type="button" variant="ghost" size="sm" icon="trash" class="del" [disabled]="busy() !== null" (click)="confirmDelete.set(true)">
                  {{ 'expenses:form.delete' | t }}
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
  `,
  styles: `
    .xform {
      display: grid;
      gap: 18px;
      padding-top: 8px;
    }
    .ask {
      display: grid;
      gap: 8px;
      margin-top: 12px;
    }
    .pair {
      display: grid;
      gap: 18px;
    }
    @media (min-width: 480px) {
      .pair.two {
        grid-template-columns: 1fr 1fr;
      }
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
export class ExpenseSheetComponent {
  protected readonly sheet = inject(ExpenseSheetService)
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  private readonly classifier = injectClassifier()
  private readonly options = injectCategoryOptions()
  protected readonly categoryOptions = computed(() => this.options().map(({ value, label }) => ({ value, label })))
  private readonly form = viewChild<ElementRef<HTMLFormElement>>('form')

  protected readonly formId = FORM_ID
  protected readonly maxDescription = MAX_DESCRIPTION
  private sessionId = 0
  private readonly session = signal<{ id: number; expense: ExpenseRow | null } | null>(null)
  protected readonly sessions = computed(() => {
    const s = this.session()
    return s ? [s] : []
  })

  protected readonly amountCents = signal<Cents | null>(null)
  protected readonly amountInvalid = signal(false)
  protected readonly description = signal('')
  private readonly debouncedDescription = signal('')
  private readonly draftCategory = signal<string | null>(null)
  private readonly manual = signal(false)
  protected readonly confirmed = signal(false)
  protected readonly date = signal('')
  protected readonly accountId = signal('')
  private readonly initialAccountId = signal('')
  private readonly submitted = signal(false)
  protected readonly busy = signal<'save' | 'delete' | null>(null)
  protected readonly saveError = signal(false)
  protected readonly confirmDelete = signal(false)

  protected readonly title = computed(() => this.i18n.t(this.session()?.expense ? 'expenses:form.editTitle' : 'expenses:form.addTitle'))
  protected readonly submitLabel = computed(() =>
    this.i18n.t(
      this.busy() === 'save' ? 'common:states.saving' : this.session()?.expense ? 'expenses:form.submitEdit' : 'expenses:form.submitAdd',
    ),
  )
  protected readonly maxDate = computed(() => maxExpenseDate(this.store.today()))
  /** Savings accounts are not offered, except the one an edited expense already uses. */
  protected readonly accounts = computed(() =>
    this.store.data().accounts.filter((a) => isSpendable(a) || a.id === this.initialAccountId()),
  )

  protected readonly suggestion = computed<Classification | null>(() => {
    const text = this.debouncedDescription().trim()
    if (text.length < 2) return null
    const result = this.classifier().classify(text)
    return result && this.store.data().categories.some((c) => c.id === result.categoryId) ? result : null
  })
  protected readonly categoryId = computed(() => (this.manual() ? this.draftCategory() : (this.suggestion()?.categoryId ?? this.draftCategory())))
  protected readonly choices = computed(() => {
    const s = this.suggestion()
    return s?.needsConfirmation ? [s.categoryId, ...s.alternatives.map((a) => a.categoryId)].slice(0, 3) : []
  })
  protected readonly showQuestion = computed(() => this.choices().length > 1 && (!this.manual() || this.confirmed()))
  protected readonly choicesText = computed(() =>
    new Intl.ListFormat(this.i18n.format().locale, { type: 'disjunction' }).format(this.choices().map((id) => this.categoryName(id))),
  )

  private readonly validation = computed(() => {
    const cents = this.amountCents()
    // The money input reports cents; an unparseable text must still fail validateAmount.
    const amount = cents !== null ? this.i18n.format().amountInput(cents) : this.amountInvalid() ? '?' : ''
    return validateExpense({ amount, description: this.description(), categoryId: this.categoryId(), date: this.date() }, this.store.today())
  })

  constructor() {
    effect(() => {
      const open = this.sheet.isOpen()
      const expense = this.sheet.expense()
      if (open) untracked(() => this.reset(expense))
    })
    effect((onCleanup) => {
      const text = this.description()
      const timer = window.setTimeout(() => this.debouncedDescription.set(text), DEBOUNCE_MS)
      onCleanup(() => window.clearTimeout(timer))
    })
  }

  private reset(expense: ExpenseRow | null): void {
    const initialAccount = expense?.accountId ?? defaultAccount(this.store.data().accounts)?.id ?? ''
    this.initialAccountId.set(initialAccount)
    this.accountId.set(initialAccount)
    this.amountCents.set(expense?.amountCents ?? null)
    this.amountInvalid.set(false)
    this.description.set(expense?.description ?? '')
    this.debouncedDescription.set(expense?.description ?? '')
    this.draftCategory.set(expense?.categoryId ?? null)
    this.manual.set(Boolean(expense))
    this.confirmed.set(false)
    this.date.set(expense?.spentOn ?? this.store.today())
    this.submitted.set(false)
    this.busy.set(null)
    this.saveError.set(false)
    this.confirmDelete.set(false)
    this.session.set({ id: ++this.sessionId, expense })
  }

  protected categoryName(id: string): string {
    return this.i18n.categoryName(this.store.data().categories, id)
  }

  protected confidencePct(s: Classification): string {
    return this.i18n.format().pct(Math.round(s.confidence * 100))
  }

  protected errorText(field: keyof ExpenseDraft): string | null {
    return this.submitted() ? fieldErrorText(this.i18n, this.validation().errors[field]) : null
  }

  protected pick(id: string | null, fromQuestion = false): void {
    if (!id) return
    this.draftCategory.set(id)
    this.manual.set(true)
    this.confirmed.set(fromQuestion)
  }

  protected close(): void {
    this.sheet.close()
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault()
    if (this.busy()) return
    this.submitted.set(true)
    this.saveError.set(false)
    const { errors, value } = this.validation()
    if (!value) {
      focusFirstInvalid(this.form()?.nativeElement, FIELD_ORDER, errors)
      return
    }
    const expense = this.session()?.expense ?? null
    const accountId = this.accountId()
    const keepLink = expense !== null && accountId === this.initialAccountId()
    const classifier = this.classifier()
    const confirmed = this.confirmed()
    this.busy.set('save')
    try {
      await this.store.save('expenses', {
        id: expense?.id ?? newId(),
        ...value,
        source: expense?.source ?? 'manual',
        recurringId: expense?.recurringId ?? null,
        importHash: expense?.importHash ?? null,
        ...(keepLink
          ? { accountId: expense.accountId, balanceAt: expense.balanceAt }
          : balanceLink(this.store.data().accounts, value.spentOn, nowStamp(), { accountId: accountId || null, mode: 'manual' })),
      })
      // Learn from the user: remember descriptions the classifier got wrong or was unsure about.
      const top = value.description ? classifier.classify(value.description) : null
      const changed = !expense || expense.description !== value.description || expense.categoryId !== value.categoryId
      if (top && changed && (top.categoryId !== value.categoryId || (confirmed && top.needsConfirmation))) {
        await this.store.save('classifier_corrections', { id: newId(), description: value.description, categoryId: value.categoryId })
      }
      this.busy.set(null)
      this.close()
    } catch {
      this.saveError.set(true)
      this.busy.set(null)
    }
  }

  protected async remove(): Promise<void> {
    const expense = this.session()?.expense
    if (!expense) return
    this.busy.set('delete')
    this.saveError.set(false)
    try {
      await this.store.remove('expenses', expense.id)
      this.busy.set(null)
      this.close()
    } catch {
      this.saveError.set(true)
      this.busy.set(null)
    }
  }
}
