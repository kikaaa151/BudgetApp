import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal } from '@angular/core'
import { dueItems } from '../../../core/cash'
import { balances, isSpendable } from '../../../data/accounts'
import { alreadyPaidRows, initialPaid } from '../../../data/payments'
import type { AccountRow } from '../../../data/types'
import { newId, nowStamp } from '../../../lib/id'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { uid } from '../../ui/layout.components'
import { TPipe } from '../../ui/pipes'
import { PaidChecklistComponent } from '../budget/accounts-editor.component'
import { MoneyFieldComponent, validationText } from '../budget/editor-kit'
import { validateAmount, validateBalance, type Result, type ValidationError } from '../budget/forms'

type Kind = AccountRow['kind']
const KINDS: readonly Kind[] = ['bank', 'cash', 'savings']

function validate(kind: Kind, raw: string): Result<number> {
  if (!raw.trim()) return { ok: true, value: 0 }
  return kind === 'bank' ? validateBalance(raw) : validateAmount(raw, { allowZero: true })
}

/** The account each field edits: the oldest one of that kind, so re-visiting the step never duplicates accounts. */
function accountsByKind(accounts: readonly AccountRow[]): Partial<Record<Kind, AccountRow>> {
  const sorted = [...accounts].sort((a, b) => (a.createdAt ?? a.asOf).localeCompare(b.createdAt ?? b.asOf))
  const out: Partial<Record<Kind, AccountRow>> = {}
  for (const a of sorted) out[a.kind] ??= a
  return out
}

/** Onboarding step "Koľko máš teraz peňazí?": current account, cash, savings and the already-paid checklist. */
@Component({
  selector: 'app-balances-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MoneyFieldComponent, PaidChecklistComponent, TPipe],
  host: { class: 'stack', style: 'gap:28px' },
  template: `
    <div class="card stack fields">
      @for (kind of kinds; track kind) {
        <app-money-field
          placeholder="0,00"
          [name]="'balance-' + kind"
          [label]="'onboarding:balances.' + kind | t"
          [hint]="hints[kind] ? (hints[kind]! | t) : null"
          [error]="errorText(kind)"
          [value]="values()[kind]"
          (valueChange)="set(kind, $event)"
        />
      }
    </div>
    @if (showPaid()) {
      <section class="paid" [attr.aria-labelledby]="paidId">
        <h2 [id]="paidId" class="strong">{{ 'budget:accounts.paid.title' | t }}</h2>
        <p class="sm muted">{{ 'budget:accounts.paid.lead' | t }}</p>
        <app-paid-checklist [items]="items" [(checked)]="checked" />
      </section>
    }
  `,
  styles: `
    .paid { display: grid; gap: 8px; animation: rise 420ms var(--ease-out) both; }
    .paid app-paid-checklist { margin-top: 6px; }
    @media (min-width: 640px) { .fields { max-width: 420px; } }
  `,
})
export class BalancesStepComponent {
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  protected readonly kinds = KINDS
  protected readonly hints: Partial<Record<Kind, string>> = { bank: 'onboarding:balances.bankHint', savings: 'onboarding:balances.savingsHint' }
  protected readonly paidId = uid('paid')
  private readonly existing = accountsByKind(this.store.data().accounts)
  protected readonly values = signal<Record<Kind, string>>(this.initialValues())
  protected readonly errors = signal<Partial<Record<Kind, ValidationError>>>({})
  protected readonly items = dueItems(this.store.data().fixed_expenses, this.store.data().fixed_payments, this.store.dashboard().period, this.store.today()).filter(
    (i) => !i.paid,
  )
  protected readonly checked = signal<ReadonlySet<string>>(initialPaid(this.items, this.store.today()))
  protected readonly showPaid = computed(() => this.items.length > 0 && (this.values().bank.trim() !== '' || this.values().cash.trim() !== ''))

  private initialValues(): Record<Kind, string> {
    const current = balances(this.store.data())
    const f = this.i18n.format()
    const text = (a: AccountRow | undefined) => {
      if (!a) return ''
      const cents = current.get(a.id) ?? a.balanceCents
      return (cents < 0 ? '-' : '') + f.amountInput(Math.abs(cents))
    }
    return { bank: text(this.existing.bank), cash: text(this.existing.cash), savings: text(this.existing.savings) }
  }

  protected errorText(kind: Kind): string | null {
    return validationText(this.i18n, this.errors()[kind])
  }

  protected set(kind: Kind, value: string): void {
    this.values.update((v) => ({ ...v, [kind]: value }))
    this.errors.update((e) => ({ ...e, [kind]: undefined }))
  }

  /** Validates and saves; false when a field has an error (shown at the field). Throws when saving fails. */
  async submit(): Promise<boolean> {
    const values = this.values()
    const results = Object.fromEntries(KINDS.map((k) => [k, validate(k, values[k])])) as Record<Kind, Result<number>>
    const failed: Partial<Record<Kind, ValidationError>> = {}
    for (const k of KINDS) {
      const result = results[k]
      if (!result.ok) failed[k] = result.error
    }
    this.errors.set(failed)
    const firstError = KINDS.find((k) => failed[k])
    if (firstError) {
      this.host.nativeElement.querySelector<HTMLElement>(`[name="balance-${firstError}"]`)?.focus()
      return false
    }
    const data = this.store.data()
    const today = this.store.today()
    const now = nowStamp()
    const current = balances(data)
    const upserts: AccountRow[] = []
    const removals: string[] = []
    for (const kind of KINDS) {
      const result = results[kind]
      if (!result.ok) continue
      const cents = result.value
      const account = this.existing[kind]
      const entered = values[kind].trim() !== '' && cents !== 0
      if (!account) {
        if (entered)
          upserts.push({ id: newId(), name: this.i18n.t(`onboarding:balances.names.${kind}`), kind, balanceCents: cents, asOf: now, createdAt: now, updatedAt: now })
        continue
      }
      if ((current.get(account.id) ?? account.balanceCents) === cents) continue
      const used = [...data.expenses, ...data.income_receipts, ...data.fixed_payments].some((r) => r.accountId === account.id)
      if (!entered && !used) removals.push(account.id)
      else upserts.push({ ...account, balanceCents: cents, asOf: now, updatedAt: now })
    }
    if (upserts.length) await this.store.save('accounts', upserts)
    if (removals.length) await this.store.remove('accounts', removals)
    const accounts = [...data.accounts.filter((a) => !removals.includes(a.id) && !upserts.some((u) => u.id === a.id)), ...upserts]
    // Checked payments are already in a spendable balance entered right now.
    if (upserts.some(isSpendable) && this.showPaid()) {
      const rows = alreadyPaidRows(this.items, this.checked() as Set<string>, accounts, today, now)
      if (rows.length) await this.store.save('fixed_payments', rows)
    }
    return true
  }
}
