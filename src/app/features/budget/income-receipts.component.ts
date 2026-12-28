import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, Injector, input, output, signal, viewChild, type OnInit } from '@angular/core'
import { balanceLink, defaultAccount, isSpendable } from '../../../data/accounts'
import type { IncomeReceiptRow, IncomeRow } from '../../../data/types'
import { newId, nowStamp } from '../../../lib/id'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { ButtonComponent } from '../../ui/button.component'
import { NoticeComponent } from '../../ui/feedback.components'
import { IconComponent } from '../../ui/icon.component'
import { uid } from '../../ui/layout.components'
import { DayPipe, MoneyPipe } from '../../ui/pipes'
import { SheetComponent } from '../../ui/sheet.component'
import { EDITOR_KIT, FormModel, inputValue } from './editor-kit'
import { minReceiptDate, validateAmount, validateNote, validateReceiptDate } from './forms'

interface Editing {
  source: IncomeRow
  receipt: IncomeReceiptRow | null
}

@Component({
  selector: 'app-receipt-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EDITOR_KIT, ButtonComponent, NoticeComponent],
  template: `
    @let v = form.values();
    @let e = form.errors();
    <form #formEl novalidate class="stack" [id]="formId()" (submit)="$event.preventDefault(); submit()">
      <p class="sm muted">{{ 'budget:receipts.source' | t: { name: editing().source.name } }}</p>
      <app-money-field name="amount" placeholder="0,00" [label]="'budget:receipts.amount' | t" [error]="e.amount | verr" [value]="v.amount" (valueChange)="form.set('amount', $event)" />
      <app-field [label]="'budget:receipts.date' | t" [hint]="'budget:receipts.dateHint' | t: { from: periodFrom(), to: periodTo() }" [error]="e.date | verr">
        <input appControl type="date" name="date" [min]="minDate()" [max]="store.today()" [value]="v.date" (input)="form.set('date', value($event))" />
      </app-field>
      @if (accounts().length > 1) {
        <app-field [label]="'budget:receipts.account' | t">
          <select appControl name="account" (change)="accountId.set(value($event))">
            @for (a of accounts(); track a.id) {
              <option [value]="a.id" [selected]="a.id === accountId()">{{ a.name }}</option>
            }
          </select>
        </app-field>
      }
      <app-field [label]="'budget:receipts.note' | t" [hint]="'budget:receipts.noteHint' | t" [error]="e.note | verr">
        <input appControl name="note" autocomplete="off" [value]="v.note" (input)="form.set('note', value($event))" />
      </app-field>
      @if (form.failed()) {
        <app-notice tone="danger" role="alert">{{ 'states.saveError' | t }}</app-notice>
      }
      @if (editing().receipt) {
        <div class="divider del">
          @if (confirmDelete()) {
            <p class="sm" role="alert">{{ 'budget:receipts.deleteConfirm' | t }}</p>
            <div class="row-btns">
              <button appBtn type="button" variant="danger" size="sm" icon="trash" [loading]="form.busy()" (click)="delete()">{{ 'budget:receipts.deleteYes' | t }}</button>
              <button appBtn type="button" size="sm" [disabled]="form.busy()" (click)="confirmDelete.set(false)">{{ 'budget:receipts.deleteNo' | t }}</button>
            </div>
          } @else {
            <div>
              <button appBtn type="button" variant="danger" size="sm" icon="trash" [disabled]="form.busy()" (click)="confirmDelete.set(true)">
                {{ 'budget:receipts.delete' | t }}
              </button>
            </div>
          }
        </div>
      }
    </form>
  `,
  styles: `
    .del { display: grid; gap: 12px; padding-top: 16px; }
    .row-btns { display: flex; flex-wrap: wrap; gap: 8px; }
  `,
})
export class ReceiptFormComponent implements OnInit {
  readonly editing = input.required<Editing>()
  readonly formId = input.required<string>()
  readonly done = output<void>()

  protected readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  private readonly formEl = viewChild.required<ElementRef<HTMLFormElement>>('formEl')
  protected readonly value = inputValue
  protected readonly confirmDelete = signal(false)
  protected form!: FormModel<{ amount: string; date: string; note: string }>
  private initialAccountId = ''
  protected readonly accountId = signal('')
  protected readonly minDate = computed(() => minReceiptDate(this.store.today()))
  protected readonly periodFrom = computed(() => this.i18n.format().date(this.store.dashboard().period.start))
  protected readonly periodTo = computed(() => this.i18n.format().date(this.store.dashboard().period.end))
  protected readonly accounts = computed(() => this.store.data().accounts.filter((a) => isSpendable(a) || a.id === this.initialAccountId))
  readonly busyChange = output<boolean>()
  private readonly injector = inject(Injector)

  ngOnInit(): void {
    const { receipt } = this.editing()
    this.initialAccountId = receipt?.accountId ?? defaultAccount(this.store.data().accounts)?.id ?? ''
    this.accountId.set(this.initialAccountId)
    this.form = new FormModel({
      amount: receipt ? this.i18n.format().amountInput(receipt.amountCents) : '',
      date: receipt?.receivedOn ?? this.store.today(),
      note: receipt?.note ?? '',
    })
    effect(() => this.busyChange.emit(this.form.busy()), { injector: this.injector })
  }

  protected submit(): void {
    const v = this.form.values()
    const today = this.store.today()
    const amount = validateAmount(v.amount)
    const date = validateReceiptDate(v.date, today)
    const note = validateNote(v.note)
    if (!amount.ok || !date.ok || !note.ok) {
      this.form.errors.set({ amount: amount.ok ? undefined : amount.error, date: date.ok ? undefined : date.error, note: note.ok ? undefined : note.error })
      const first = !amount.ok ? 'amount' : !date.ok ? 'date' : 'note'
      this.formEl().nativeElement.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      return
    }
    const { source, receipt } = this.editing()
    const accountId = this.accountId()
    const keepLink = receipt !== null && accountId === this.initialAccountId
    void this.form.run(async () => {
      await this.store.save('income_receipts', {
        id: receipt?.id ?? newId(),
        sourceId: source.id,
        amountCents: amount.value,
        receivedOn: date.value,
        note: note.value,
        ...(keepLink
          ? { accountId: receipt.accountId, balanceAt: receipt.balanceAt }
          : balanceLink(this.store.data().accounts, date.value, nowStamp(), { accountId: accountId || null, mode: 'manual' })),
      })
      this.done.emit()
    })
  }

  protected delete(): void {
    const receipt = this.editing().receipt
    if (!receipt) return
    void this.form.run(async () => {
      await this.store.remove('income_receipts', receipt.id)
      this.done.emit()
    })
  }
}

/** Received amounts of irregular income in the current period (settings › income). Renders nothing without irregular sources. */
@Component({
  selector: 'app-income-receipts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EDITOR_KIT, SheetComponent, ReceiptFormComponent, ButtonComponent, IconComponent, MoneyPipe, DayPipe],
  host: { style: 'display:block' },
  template: `
    @if (sources().length) {
      <section [attr.aria-labelledby]="headingId">
        <h2 class="strong" [id]="headingId">{{ 'budget:receipts.title' | t }}</h2>
        <p class="sm muted">{{ 'budget:receipts.period' | t: { from: periodFrom(), to: periodTo() } }}</p>
        <div class="list">
          @for (s of sources(); track s.source.id) {
            <div>
              <div class="inner">
                <div class="head">
                  <div class="row-h">
                    <span class="name">{{ s.source.name }}</span>
                    <span class="num amt">{{ s.received | money }}</span>
                  </div>
                  <p class="sm muted">{{ s.summary }}</p>
                </div>
                @if (s.receipts.length === 0) {
                  <p class="sm muted none">{{ 'budget:receipts.none' | t }}</p>
                } @else {
                  <ul [attr.aria-label]="'budget:receipts.listLabel' | t: { name: s.source.name }">
                    @for (r of s.receipts; track r.id) {
                      <li>
                        <button type="button" class="li" (click)="open(s.source, r)">
                          <span class="sm muted num date">{{ r.receivedOn | day }}</span>
                          <span class="t"><b [class.muted]="!r.note">{{ r.note || ('budget:receipts.noNote' | t) }}</b></span>
                          <span class="num">{{ r.amountCents | money }}</span>
                          <app-icon name="pencil" [size]="16" class="muted" />
                          <span class="sr-only">{{ 'actions.edit' | t }}</span>
                        </button>
                      </li>
                    }
                  </ul>
                }
              </div>
              <button appBtn type="button" icon="plus" class="add" [attr.aria-label]="'budget:receipts.addFor' | t: { name: s.source.name }" (click)="open(s.source, null)">
                {{ 'budget:receipts.add' | t }}
              </button>
            </div>
          }
        </div>
      </section>
    }
    <app-sheet [open]="sheetOpen()" [title]="(editing()?.receipt ? 'budget:receipts.editTitle' : 'budget:receipts.add') | t" (closeRequest)="close()">
      @for (e of editingList(); track e) {
        <app-receipt-form [editing]="e" [formId]="formId" (done)="close()" (busyChange)="formBusy.set($event)" />
      }
      <div sheet-actions>
        <button appBtn type="button" variant="ghost" [disabled]="formBusy()" (click)="close()">{{ 'actions.cancel' | t }}</button>
        <button appBtn type="submit" variant="primary" [attr.form]="formId" [loading]="formBusy()">
          {{ (editing()?.receipt ? 'actions.save' : 'budget:receipts.submitAdd') | t }}
        </button>
      </div>
    </app-sheet>
  `,
  styles: `
    .list { display: grid; gap: 16px; margin-top: 12px; }
    .head { padding: 12px 16px; }
    .head .name { white-space: normal; overflow-wrap: anywhere; }
    .none { padding: 12px 16px; border-top: 1px solid var(--line); }
    ul { border-top: 1px solid var(--line); }
    li + li { border-top: 1px solid var(--line); }
    .li { min-height: 52px; font-size: var(--fs-sm); }
    .li .t b { font-weight: 500; white-space: normal; overflow-wrap: anywhere; }
    .date { width: 52px; flex: none; }
    .add { margin-top: 12px; }
  `,
})
export class IncomeReceiptsComponent {
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly headingId = uid('receipts')
  protected readonly formId = uid('receipt-form')
  protected readonly editing = signal<Editing | null>(null)
  protected readonly sheetOpen = signal(false)
  protected readonly formBusy = signal(false)
  protected readonly editingList = computed(() => {
    const e = this.editing()
    return e ? [e] : []
  })
  protected readonly periodFrom = computed(() => this.i18n.format().date(this.store.dashboard().period.start))
  protected readonly periodTo = computed(() => this.i18n.format().date(this.store.dashboard().period.end))

  protected readonly sources = computed(() => {
    const data = this.store.data()
    const { period } = this.store.dashboard()
    const f = this.i18n.format()
    return data.income_sources
      .filter((s) => s.kind === 'irregular')
      .sort((a, b) => a.name.localeCompare(b.name, f.locale))
      .map((source) => {
        const receipts = data.income_receipts
          .filter((r) => r.sourceId === source.id && r.receivedOn >= period.start && r.receivedOn <= period.end)
          .sort((a, b) => b.receivedOn.localeCompare(a.receivedOn) || b.updatedAt.localeCompare(a.updatedAt))
        const received = receipts.reduce((s, r) => s + r.amountCents, 0)
        const diff = received - source.amountCents
        const expected = this.i18n.t('budget:receipts.expected', { amount: f.money(source.amountCents) })
        const extra =
          diff === 0 ? '' : ` · ${diff > 0 ? this.i18n.t('budget:receipts.extra', { amount: f.money(diff) }) : this.i18n.t('budget:receipts.missing', { amount: f.money(-diff) })}`
        return { source, receipts, received, summary: expected + extra }
      })
  })

  protected open(source: IncomeRow, receipt: IncomeReceiptRow | null): void {
    this.editing.set({ source, receipt })
    this.sheetOpen.set(true)
  }

  protected close(): void {
    this.sheetOpen.set(false)
  }
}
