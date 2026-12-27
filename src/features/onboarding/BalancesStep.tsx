import { useId, useImperativeHandle, useState, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { dueItems } from '../../core/cash'
import { balances, isSpendable } from '../../data/accounts'
import { alreadyPaidRows, initialPaid } from '../../data/payments'
import { useDashboard, useData } from '../../data/store'
import type { AccountRow } from '../../data/types'
import { useFormat } from '../../lib/format'
import { newId, nowStamp } from '../../lib/id'
import { MoneyField } from '../../ui/Field'
import { PaidChecklist } from '../budget/AccountsEditor'
import { validateAmount, validateBalance, type Result, type ValidationError } from '../budget/forms'
import { useErrorText } from '../budget/hooks'

type Kind = AccountRow['kind']
const KINDS: readonly Kind[] = ['bank', 'cash', 'savings']

export interface BalancesStepHandle {
  /** Validates and saves; false when a field has an error (shown at the field). Throws when saving fails. */
  submit(): Promise<boolean>
}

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

export function BalancesStep({ ref }: { ref?: Ref<BalancesStepHandle> }) {
  const { t } = useTranslation('onboarding')
  const f = useFormat()
  const errorText = useErrorText()
  const { data, today, save, remove } = useData()
  const { period } = useDashboard()
  const [existing] = useState(() => accountsByKind(data.accounts))
  const [values, setValues] = useState<Record<Kind, string>>(() => {
    const current = balances(data)
    const text = (a: AccountRow | undefined) => {
      if (!a) return ''
      const cents = current.get(a.id) ?? a.balanceCents
      return (cents < 0 ? '-' : '') + f.amountInput(Math.abs(cents))
    }
    return { bank: text(existing.bank), cash: text(existing.cash), savings: text(existing.savings) }
  })
  const [errors, setErrors] = useState<Partial<Record<Kind, ValidationError>>>({})
  const paidId = useId()
  const [items] = useState(() => dueItems(data.fixed_expenses, data.fixed_payments, period, today).filter((i) => !i.paid))
  const [checked, setChecked] = useState(() => initialPaid(items, today))
  const showPaid = items.length > 0 && (values.bank.trim() !== '' || values.cash.trim() !== '')

  useImperativeHandle(ref, () => ({
    async submit() {
      const results = Object.fromEntries(KINDS.map((k) => [k, validate(k, values[k])])) as Record<Kind, Result<number>>
      const failed: Partial<Record<Kind, ValidationError>> = {}
      for (const k of KINDS) {
        const result = results[k]
        if (!result.ok) failed[k] = result.error
      }
      setErrors(failed)
      const firstError = KINDS.find((k) => failed[k])
      if (firstError) {
        document.querySelector<HTMLElement>(`[name="balance-${firstError}"]`)?.focus()
        return false
      }
      const now = nowStamp()
      const current = balances(data)
      const upserts: AccountRow[] = []
      const removals: string[] = []
      for (const kind of KINDS) {
        const result = results[kind]
        if (!result.ok) continue
        const cents = result.value
        const account = existing[kind]
        const entered = values[kind].trim() !== '' && cents !== 0
        if (!account) {
          if (entered) upserts.push({ id: newId(), name: t(`balances.names.${kind}`), kind, balanceCents: cents, asOf: now, createdAt: now, updatedAt: now })
          continue
        }
        if ((current.get(account.id) ?? account.balanceCents) === cents) continue
        const used = [...data.expenses, ...data.income_receipts, ...data.fixed_payments].some((r) => r.accountId === account.id)
        if (!entered && !used) removals.push(account.id)
        else upserts.push({ ...account, balanceCents: cents, asOf: now, updatedAt: now })
      }
      if (upserts.length) await save('accounts', upserts)
      if (removals.length) await remove('accounts', removals)
      const accounts = [...data.accounts.filter((a) => !removals.includes(a.id) && !upserts.some((u) => u.id === a.id)), ...upserts]
      // Checked payments are already in a spendable balance entered right now.
      if (upserts.some(isSpendable) && showPaid) {
        const rows = alreadyPaidRows(items, checked, accounts, today, now)
        if (rows.length) await save('fixed_payments', rows)
      }
      return true
    },
  }))

  const field = (kind: Kind, hint?: string) => (
    <MoneyField
      label={t(`balances.${kind}`)}
      name={`balance-${kind}`}
      placeholder="0,00"
      hint={hint}
      value={values[kind]}
      error={errorText(errors[kind])}
      onChange={(e) => {
        const value = e.target.value
        setValues((v) => ({ ...v, [kind]: value }))
        setErrors((x) => ({ ...x, [kind]: undefined }))
      }}
    />
  )

  return (
    <div className="grid gap-8">
      <div className="grid max-w-xs gap-4">
        {field('bank', t('balances.bankHint'))}
        {field('cash')}
        {field('savings', t('balances.savingsHint'))}
      </div>
      {showPaid ? (
        <section aria-labelledby={paidId}>
          <h2 id={paidId} className="text-base font-semibold">
            {t('budget:accounts.paid.title')}
          </h2>
          <p className="mt-1 mb-3 text-sm text-muted">{t('budget:accounts.paid.lead')}</p>
          <PaidChecklist items={items} checked={checked} onChange={setChecked} />
        </section>
      ) : null}
    </div>
  )
}
