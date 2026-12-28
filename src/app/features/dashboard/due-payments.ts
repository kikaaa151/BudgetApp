import { NgTemplateOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core'
import { RouterLink } from '@angular/router'
import { dueItems, paymentId, type DueItem } from '../../../core/cash'
import { defaultAccount, spendableAccounts } from '../../../data/accounts'
import { fixedPaymentRow } from '../../../data/payments'
import type { Dashboard } from '../../../data/selectors'
import { nowStamp } from '../../../lib/id'
import { DataStore } from '../../services/data-store'
import { ButtonComponent } from '../../ui/button.component'
import { CheckCircleComponent, EmptyStateComponent, NoticeComponent } from '../../ui/feedback.components'
import { FieldComponent, FieldControlDirective } from '../../ui/form.components'
import { DisclosureComponent, SectionHeaderComponent } from '../../ui/layout.components'
import { DayPipe, MoneyPipe, TPipe } from '../../ui/pipes'
import { SheetComponent } from '../../ui/sheet.component'

interface Row {
  key: string
  item: DueItem
  name: string
}

@Component({
  selector: 'app-dash-payments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    SectionHeaderComponent,
    CheckCircleComponent,
    EmptyStateComponent,
    NoticeComponent,
    DisclosureComponent,
    SheetComponent,
    FieldComponent,
    FieldControlDirective,
    ButtonComponent,
    TPipe,
    MoneyPipe,
    DayPipe,
  ],
  host: { style: 'display:block' },
  template: `
    <ng-template #row let-r>
      <div class="li" [class.is-done]="r.item.paid">
        <app-check
          [checked]="r.item.paid"
          [disabled]="busy() === r.key"
          [label]="'dashboard:payments.paidFor' | t: { name: r.name }"
          (checkedChange)="toggle(r, $event)"
        />
        <span class="t">
          <b [title]="r.name">{{ r.name }}</b>
          <span>
            {{ 'dashboard:payments.due' | t: { date: (r.item.dueDate | day) } }}
            @if (r.item.overdue && !r.item.paid) {
              · <span class="tone-warn strong" style="display:inline">{{ 'dashboard:payments.overdue' | t }}</span>
            }
          </span>
        </span>
        <span class="num amt">{{ r.item.amountCents | money }}</span>
      </div>
    </ng-template>

    <section aria-labelledby="dash-payments">
      <app-section-header
        headingId="dash-payments"
        [title]="'dashboard:payments.title' | t"
        link="/settings/fixed"
        [linkLabel]="'dashboard:payments.edit' | t"
      />
      <div class="inner">
        @if (rows().length === 0) {
          <app-empty [title]="'dashboard:payments.empty' | t" [body]="'dashboard:payments.emptyHint' | t" />
        } @else {
          @if (open().length) {
            <div role="group" [attr.aria-label]="'dashboard:payments.listLabel' | t">
              @for (r of open(); track r.key) {
                <ng-container *ngTemplateOutlet="row; context: { $implicit: r }" />
              }
            </div>
          }
          <div class="li" [class.divider]="open().length" aria-live="polite">
            @if (unpaidCents() > 0) {
              <span class="t"><b>{{ 'dashboard:payments.unpaidTotal' | t }}</b></span>
              <span class="num amt">{{ unpaidCents() | money }}</span>
            } @else {
              <app-notice tone="ok">{{ 'dashboard:payments.allPaid' | t }}</app-notice>
            }
          </div>
          @if (paid().length) {
            <app-disclosure class="divider" [summary]="'dashboard:payments.paidSection' | t: { count: paid().length }">
              <div role="group" class="divider" [attr.aria-label]="'dashboard:payments.paidListLabel' | t">
                @for (r of paid(); track r.key) {
                  <ng-container *ngTemplateOutlet="row; context: { $implicit: r }" />
                }
              </div>
            </app-disclosure>
          }
        }
        @if (failed()) {
          <div role="alert" class="pad divider"><app-notice tone="danger">{{ 'common:states.saveError' | t }}</app-notice></div>
        }
      </div>
      @if (!d().cash) {
        <a class="link mx-1" routerLink="/settings/accounts">{{ 'dashboard:cash.enterBalance' | t }}</a>
      }
    </section>

    <app-sheet [open]="!!picking()" [title]="'dashboard:payments.pickTitle' | t: { name: picking()?.name ?? '' }" (closeRequest)="closePicker()">
      @if (picking(); as p) {
        <div class="stack pb-2">
          <p class="sm muted num">{{ 'dashboard:payments.pickLead' | t: { amount: (p.item.amountCents | money), date: (p.item.dueDate | day: 'date') } }}</p>
          <app-field [label]="'dashboard:payments.paidFrom' | t">
            <select appControl (change)="accountId.set($any($event.target).value)">
              @for (a of accounts(); track a.id) {
                <option [value]="a.id" [selected]="a.id === accountId()">{{ a.name }}</option>
              }
            </select>
          </app-field>
          @if (pickFailed()) {
            <div role="alert"><app-notice tone="danger">{{ 'common:states.saveError' | t }}</app-notice></div>
          }
        </div>
      }
      <div sheet-actions>
        <button appBtn variant="ghost" type="button" [disabled]="pickBusy()" (click)="closePicker()">{{ 'common:actions.cancel' | t }}</button>
        <button appBtn variant="primary" type="button" [loading]="pickBusy()" (click)="confirmPick()">{{ 'dashboard:payments.markPaid' | t }}</button>
      </div>
    </app-sheet>
  `,
})
export class DashPaymentsComponent {
  readonly d = input.required<Dashboard>()
  private readonly store = inject(DataStore)

  protected readonly busy = signal<string | null>(null)
  protected readonly failed = signal(false)
  /** Items ticked in this visit stay in place so the change is visible and can be undone. */
  private readonly touched = signal<ReadonlySet<string>>(new Set())
  protected readonly picking = signal<Row | null>(null)
  protected readonly accountId = signal('')
  protected readonly pickBusy = signal(false)
  protected readonly pickFailed = signal(false)

  protected readonly accounts = computed(() => spendableAccounts(this.store.data().accounts))
  protected readonly rows = computed<Row[]>(() => {
    const data = this.store.data()
    const d = this.d()
    const items = d.cash?.items ?? dueItems(data.fixed_expenses, data.fixed_payments, d.period, this.store.today())
    return items.map((item) => ({
      key: paymentId(item.fixedId, item.dueDate),
      item,
      name: data.fixed_expenses.find((x) => x.id === item.fixedId)?.name ?? '',
    }))
  })
  protected readonly open = computed(() => this.rows().filter((r) => !r.item.paid || this.touched().has(r.key)))
  protected readonly paid = computed(() => this.rows().filter((r) => r.item.paid && !this.touched().has(r.key)))
  protected readonly unpaidCents = computed(() => this.rows().filter((r) => !r.item.paid).reduce((s, r) => s + r.item.amountCents, 0))

  protected async toggle(row: Row, isPaid: boolean): Promise<void> {
    this.touched.update((prev) => new Set(prev).add(row.key))
    const data = this.store.data()
    if (isPaid && spendableAccounts(data.accounts).length > 1) {
      this.accountId.set(defaultAccount(data.accounts)?.id ?? '')
      this.pickFailed.set(false)
      this.picking.set(row)
      return
    }
    this.busy.set(row.key)
    this.failed.set(false)
    try {
      if (isPaid) await this.store.save('fixed_payments', fixedPaymentRow(row.item, data.accounts, this.store.today(), nowStamp()))
      else await this.store.remove('fixed_payments', row.key)
    } catch {
      this.failed.set(true)
    } finally {
      this.busy.set(null)
    }
  }

  protected async confirmPick(): Promise<void> {
    const row = this.picking()
    if (!row) return
    this.pickBusy.set(true)
    this.pickFailed.set(false)
    try {
      const data = this.store.data()
      await this.store.save('fixed_payments', fixedPaymentRow(row.item, data.accounts, this.store.today(), nowStamp(), { accountId: this.accountId() }))
      this.picking.set(null)
    } catch {
      this.pickFailed.set(true)
    } finally {
      this.pickBusy.set(false)
    }
  }

  protected closePicker(): void {
    if (!this.pickBusy()) this.picking.set(null)
  }
}
