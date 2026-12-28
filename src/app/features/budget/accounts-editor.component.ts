import { ChangeDetectionStrategy, Component, computed, effect, inject, Injector, input, model, output, signal, untracked, type OnInit } from '@angular/core'
import { dueItems, type DueItem } from '../../../core/cash'
import { todayIso } from '../../../core/period'
import { balances, isSpendable } from '../../../data/accounts'
import { alreadyPaidRows, initialPaid, paidKey } from '../../../data/payments'
import type { AccountRow } from '../../../data/types'
import { newId, nowStamp } from '../../../lib/id'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { ButtonComponent } from '../../ui/button.component'
import { CheckCircleComponent, NoticeComponent, SegmentedComponent, type SegmentOption } from '../../ui/feedback.components'
import { SheetComponent } from '../../ui/sheet.component'
import { MoneyPipe, TPipe } from '../../ui/pipes'
import { EDITOR_KIT, emitDirty, FormModel, inputValue, type RowView } from './editor-kit'
import { validateBalance, validateName } from './forms'

type Kind = AccountRow['kind']
const KINDS: readonly Kind[] = ['bank', 'cash', 'savings']

/** Unpaid fixed payments of the period with a check each: `<app-paid-checklist [items]="due" [(checked)]="keys" />`. */
@Component({
  selector: 'app-paid-checklist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CheckCircleComponent, MoneyPipe, TPipe],
  host: { style: 'display:block' },
  template: `
    <ul class="inner" [attr.aria-label]="'budget:accounts.paid.listLabel' | t">
      @for (i of items(); track key(i)) {
        @let name = nameOf(i.fixedId);
        @let due = 'budget:accounts.paid.due' | t: { date: date(i.dueDate) };
        <li>
          <label class="li">
            <app-check [checked]="checked().has(key(i))" (checkedChange)="toggle(i, $event)" [label]="name + ', ' + due" />
            <span class="t"><b>{{ name }}</b><span class="num">{{ due }}</span></span>
            <span class="num amt">{{ i.amountCents | money }}</span>
          </label>
        </li>
      }
    </ul>
  `,
  styles: `
    li + li { border-top: 1px solid var(--line); }
    label { cursor: pointer; padding-left: 6px; }
    .t b { white-space: normal; overflow-wrap: anywhere; }
  `,
})
export class PaidChecklistComponent {
  readonly items = input.required<readonly DueItem[]>()
  readonly checked = model.required<ReadonlySet<string>>()

  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly key = paidKey

  protected nameOf(id: string): string {
    return this.store.data().fixed_expenses.find((x) => x.id === id)?.name ?? ''
  }

  protected date(iso: string): string {
    return this.i18n.format().date(iso)
  }

  protected toggle(item: DueItem, on: boolean): void {
    const next = new Set(this.checked())
    if (on) next.add(paidKey(item))
    else next.delete(paidKey(item))
    this.checked.set(next)
  }
}

@Component({
  selector: 'app-already-paid-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SheetComponent, PaidChecklistComponent, ButtonComponent, NoticeComponent, TPipe],
  template: `
    <app-sheet [open]="open()" [title]="'budget:accounts.paid.title' | t" (closeRequest)="closed.emit()">
      @if (open()) {
        <div class="stack">
          <p class="sm muted">{{ 'budget:accounts.paid.lead' | t }}</p>
          <app-paid-checklist [items]="items()" [(checked)]="checked" />
          @if (failed()) {
            <app-notice tone="danger" role="alert">{{ 'states.saveError' | t }}</app-notice>
          }
        </div>
      }
      <div sheet-actions>
        <button appBtn type="button" variant="ghost" [disabled]="busy()" (click)="closed.emit()">{{ 'budget:accounts.paid.skip' | t }}</button>
        <button appBtn type="button" variant="primary" [loading]="busy()" (click)="confirm()">{{ 'budget:accounts.paid.confirm' | t }}</button>
      </div>
    </app-sheet>
  `,
})
export class AlreadyPaidSheetComponent {
  readonly items = input.required<readonly DueItem[]>()
  readonly open = input.required<boolean>()
  readonly closed = output<void>()

  private readonly store = inject(DataStore)
  protected readonly checked = signal<ReadonlySet<string>>(new Set())
  protected readonly busy = signal(false)
  protected readonly failed = signal(false)

  constructor() {
    effect(() => {
      if (!this.open()) return
      const items = this.items()
      untracked(() => {
        this.checked.set(initialPaid(items, this.store.today()))
        this.busy.set(false)
        this.failed.set(false)
      })
    })
  }

  protected async confirm(): Promise<void> {
    const rows = alreadyPaidRows(this.items(), this.checked() as Set<string>, this.store.data().accounts, this.store.today(), nowStamp())
    if (!rows.length) return this.closed.emit()
    this.busy.set(true)
    this.failed.set(false)
    try {
      await this.store.save('fixed_payments', rows)
      this.closed.emit()
    } catch {
      this.failed.set(true)
      this.busy.set(false)
    }
  }
}

@Component({
  selector: 'app-account-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EDITOR_KIT, SegmentedComponent],
  template: `
    @let v = form.values();
    @let e = form.errors();
    <app-entry-form
      [title]="(item() ? 'budget:accounts.editTitle' : 'budget:accounts.add') | t"
      [submitLabel]="(item() ? 'budget:accounts.update' : 'budget:accounts.add') | t"
      [busy]="form.busy()"
      [failed]="form.failed()"
      [deletable]="!!item()"
      [deleteDisabled]="used()"
      (submitted)="submit()"
      (cancelled)="done.emit()"
      (deleted)="delete()"
    >
      <div class="field">
        <span class="lbl" aria-hidden="true">{{ 'budget:accounts.kind' | t }}</span>
        <app-segmented [options]="kinds()" [value]="v.kind" (valueChange)="changeKind($event)" [label]="'budget:accounts.kind' | t" />
      </div>
      <app-field [label]="'budget:accounts.name' | t" [error]="e.name | verr">
        <input appControl name="name" autocomplete="off" [placeholder]="'budget:accounts.defaultName.' + v.kind | t" [value]="v.name" (input)="form.set('name', value($event))" />
      </app-field>
      <app-money-field
        name="balance"
        placeholder="0,00"
        [label]="'budget:accounts.balance.' + v.kind | t"
        [hint]="balanceHint()"
        [error]="e.balance | verr"
        [value]="v.balance"
        (valueChange)="form.set('balance', $event)"
      />
      @if (v.kind === 'savings') {
        <p class="sm muted">{{ 'budget:accounts.savingsHint' | t }}</p>
      }
      @if (used()) {
        <p class="sm muted">{{ 'budget:accounts.inUse' | t }}</p>
      }
    </app-entry-form>
  `,
})
export class AccountFormComponent implements OnInit {
  readonly item = input<AccountRow | null>(null)
  readonly done = output<void>()
  readonly dirtyChange = output<boolean>()
  /** The first spendable account was saved (time to ask which payments are already paid). */
  readonly firstSpendableSaved = output<void>()

  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  private readonly injector = inject(Injector)
  protected readonly value = inputValue
  protected form!: FormModel<{ name: string; kind: Kind; balance: string }>
  private firstSpendable = false
  protected readonly kinds = computed<SegmentOption<Kind>[]>(() => KINDS.map((value) => ({ value, label: this.i18n.t(`budget:accounts.kinds.${value}`) })))
  protected readonly used = computed(() => {
    const item = this.item()
    const d = this.store.data()
    return item !== null && [...d.expenses, ...d.income_receipts, ...d.fixed_payments].some((r) => r.accountId === item.id)
  })
  protected readonly balanceHint = computed(() => {
    const item = this.item()
    return item
      ? this.i18n.t('budget:accounts.balanceHintEdit', { date: this.i18n.format().date(todayIso(new Date(item.asOf))) })
      : this.i18n.t('budget:accounts.balanceHint')
  })

  ngOnInit(): void {
    const item = this.item()
    const data = this.store.data()
    const current = item ? (balances(data).get(item.id) ?? item.balanceCents) : null
    this.firstSpendable = !data.accounts.some(isSpendable)
    this.form = new FormModel({
      name: item?.name ?? (data.accounts.length === 0 ? this.i18n.t('budget:accounts.defaultName.bank') : ''),
      kind: item?.kind ?? ('bank' as Kind),
      balance: current === null ? '' : (current < 0 ? '-' : '') + this.i18n.format().amountInput(Math.abs(current)),
    })
    emitDirty(this.injector, this.form, this.dirtyChange)
  }

  protected changeKind(next: Kind): void {
    const v = this.form.values()
    if (v.name === this.i18n.t(`budget:accounts.defaultName.${v.kind}`)) this.form.set('name', this.i18n.t(`budget:accounts.defaultName.${next}`))
    this.form.set('kind', next)
  }

  protected submit(): void {
    const v = this.form.values()
    const name = validateName(v.name)
    const balance = validateBalance(v.balance)
    if (!name.ok || !balance.ok) {
      this.form.errors.set({ name: name.ok ? undefined : name.error, balance: balance.ok ? undefined : balance.error })
      return
    }
    const item = this.item()
    void this.form.run(async () => {
      const stamp = nowStamp()
      await this.store.save('accounts', {
        id: item?.id ?? newId(),
        name: name.value,
        kind: v.kind,
        balanceCents: balance.value,
        asOf: stamp,
        createdAt: item?.createdAt ?? stamp,
      })
      this.done.emit()
      if (this.firstSpendable && v.kind !== 'savings') this.firstSpendableSaved.emit()
    })
  }

  protected delete(): void {
    const item = this.item()
    if (!item) return
    void this.form.run(async () => {
      await this.store.remove('accounts', item.id)
      this.done.emit()
    })
  }
}

/** Accounts and cash with balances; after the first spendable account asks which payments are already paid. */
@Component({
  selector: 'app-accounts-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EDITOR_KIT, AccountFormComponent, AlreadyPaidSheetComponent],
  template: `
    <app-list-editor
      [items]="items()"
      [row]="row"
      [listLabel]="'budget:accounts.title' | t"
      [addLabel]="'budget:accounts.add' | t"
      [empty]="'budget:accounts.empty' | t"
      [footer]="footer()"
      [openAddWhenEmpty]="openAddWhenEmpty()"
      (draftChange)="draftChange.emit($event)"
    >
      <ng-template let-item let-slot="slot">
        <app-account-form [item]="item" (done)="slot.close()" (dirtyChange)="slot.dirty($event)" (firstSpendableSaved)="askPaid()" />
      </ng-template>
    </app-list-editor>
    <app-already-paid-sheet [items]="paidItems()" [open]="paidOpen()" (closed)="paidOpen.set(false)" />
  `,
})
export class AccountsEditorComponent {
  readonly openAddWhenEmpty = input(false)
  readonly draftChange = output<boolean>()

  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly paidItems = signal<DueItem[]>([])
  protected readonly paidOpen = signal(false)
  private readonly current = computed(() => balances(this.store.data()))
  protected readonly items = computed(() => {
    const locale = this.i18n.format().locale
    return [...this.store.data().accounts].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name, locale))
  })
  protected readonly footer = computed(() => {
    const accounts = this.store.data().accounts
    const spendable = accounts.filter(isSpendable)
    const hasSavings = spendable.length < accounts.length
    if (!(spendable.length > 1 || (hasSavings && spendable.length > 0))) return null
    const total = spendable.reduce((s, a) => s + (this.current().get(a.id) ?? a.balanceCents), 0)
    return {
      label: this.i18n.t(hasSavings ? 'budget:accounts.totalSpendable' : 'budget:accounts.total'),
      amount: this.i18n.format().signedMoney(total),
    }
  })
  protected readonly row = (a: AccountRow): RowView => {
    const f = this.i18n.format()
    return {
      title: a.name,
      meta: `${this.i18n.t(`budget:accounts.kinds.${a.kind}`)} · ${this.i18n.t('budget:accounts.asOf', { date: f.date(todayIso(new Date(a.asOf))) })}`,
      amount: f.signedMoney(this.current().get(a.id) ?? a.balanceCents),
    }
  }

  protected askPaid(): void {
    const data = this.store.data()
    const unpaid = dueItems(data.fixed_expenses, data.fixed_payments, this.store.dashboard().period, this.store.today()).filter((i) => !i.paid)
    if (!unpaid.length) return
    this.paidItems.set(unpaid)
    this.paidOpen.set(true)
  }
}
