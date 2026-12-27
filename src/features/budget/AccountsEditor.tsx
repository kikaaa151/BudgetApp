import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { dueItems, type DueItem } from '../../core/cash'
import { todayIso } from '../../core/period'
import { balances, isSpendable } from '../../data/accounts'
import { alreadyPaidRows, initialPaid, paidKey } from '../../data/payments'
import { useDashboard, useData } from '../../data/store'
import type { AccountRow } from '../../data/types'
import { useFormat } from '../../lib/format'
import { newId, nowStamp } from '../../lib/id'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { ChoiceGroup, MoneyField, TextField } from '../../ui/Field'
import { StatusNote } from '../../ui/primitives'
import { validateBalance, validateName } from './forms'
import { useErrorText, useFormState, useReportDirty } from './hooks'
import { EntryForm, ListEditor, type EditorProps, type FormSlot } from './ListEditor'

const KINDS: readonly AccountRow['kind'][] = ['bank', 'cash', 'savings']

export function PaidChecklist({
  items,
  checked,
  onChange,
}: {
  items: readonly DueItem[]
  checked: ReadonlySet<string>
  onChange: (next: Set<string>) => void
}) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const { data } = useData()
  const nameOf = (id: string) => data.fixed_expenses.find((x) => x.id === id)?.name ?? ''
  return (
    <ul className="divide-y divide-line border-y border-line" aria-label={t('accounts.paid.listLabel')}>
      {items.map((i) => {
        const key = paidKey(i)
        return (
          <li key={key}>
            <label className="grid min-h-11 cursor-pointer grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-3 py-2">
              <input
                type="checkbox"
                className="size-5 accent-[var(--c-accent)]"
                checked={checked.has(key)}
                onChange={(e) => {
                  const next = new Set(checked)
                  if (e.target.checked) next.add(key)
                  else next.delete(key)
                  onChange(next)
                }}
              />
              <span className="min-w-0">
                <span className="block font-medium break-words">{nameOf(i.fixedId)}</span>
                <span className="block text-sm text-muted num">{t('accounts.paid.due', { date: f.date(i.dueDate) })}</span>
              </span>
              <span className="text-right font-medium num">{f.money(i.amountCents)}</span>
            </label>
          </li>
        )
      })}
    </ul>
  )
}

function AccountForm({ item, close, onDirty, onFirstSaved }: FormSlot<AccountRow> & { onFirstSaved: () => void }) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const errorText = useErrorText()
  const { data, save, remove } = useData()
  const current = item ? (balances(data).get(item.id) ?? item.balanceCents) : null
  const first = data.accounts.length === 0
  const firstSpendable = !data.accounts.some(isSpendable)
  const form = useFormState({
    name: item?.name ?? (first ? t('accounts.defaultName.bank') : ''),
    kind: item?.kind ?? ('bank' as AccountRow['kind']),
    balance: current === null ? '' : (current < 0 ? '-' : '') + f.amountInput(Math.abs(current)),
  })
  useReportDirty(onDirty, form.dirty)
  const groupName = useId()
  const kind = form.values.kind
  const used =
    item !== null &&
    [...data.expenses, ...data.income_receipts, ...data.fixed_payments].some((r) => r.accountId === item.id)

  const changeKind = (next: AccountRow['kind']) => {
    if (form.values.name === t(`accounts.defaultName.${kind}`)) form.setField('name', t(`accounts.defaultName.${next}`))
    form.setField('kind', next)
  }

  const submit = () => {
    const name = validateName(form.values.name)
    const balance = validateBalance(form.values.balance)
    if (!name.ok || !balance.ok) {
      form.setErrors({ name: name.ok ? undefined : name.error, balance: balance.ok ? undefined : balance.error })
      return
    }
    void form.run(async () => {
      const stamp = nowStamp()
      await save('accounts', { id: item?.id ?? newId(), name: name.value, kind, balanceCents: balance.value, asOf: stamp, createdAt: item?.createdAt ?? stamp })
      close()
      if (firstSpendable && kind !== 'savings') onFirstSaved()
    })
  }

  return (
    <EntryForm
      title={item ? t('accounts.editTitle') : t('accounts.add')}
      submitLabel={item ? t('accounts.update') : t('accounts.add')}
      busy={form.busy}
      failed={form.failed}
      onSubmit={submit}
      onCancel={close}
      deleteDisabled={used}
      onDelete={
        item
          ? () =>
              void form.run(async () => {
                await remove('accounts', item.id)
                close()
              })
          : undefined
      }
    >
      <ChoiceGroup
        legend={t('accounts.kind')}
        name={groupName}
        value={kind}
        options={KINDS.map((value) => ({ value, label: t(`accounts.kinds.${value}`) }))}
        onChange={changeKind}
      />
      <TextField label={t('accounts.name')} placeholder={t(`accounts.defaultName.${kind}`)} error={errorText(form.errors.name)} {...form.bind('name')} />
      <MoneyField
        label={t(`accounts.balance.${kind}`)}
        placeholder="0,00"
        hint={item ? t('accounts.balanceHintEdit', { date: f.date(todayIso(new Date(item.asOf))) }) : t('accounts.balanceHint')}
        error={errorText(form.errors.balance)}
        {...form.bind('balance')}
      />
      {kind === 'savings' ? <p className="text-sm text-muted">{t('accounts.savingsHint')}</p> : null}
      {used ? <p className="text-sm text-muted">{t('accounts.inUse')}</p> : null}
    </EntryForm>
  )
}

function AlreadyPaidDialog({ items, onClose }: { items: DueItem[]; onClose: () => void }) {
  const { t } = useTranslation('budget')
  const { data, today, save } = useData()
  const [checked, setChecked] = useState(() => initialPaid(items, today))
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const confirm = async () => {
    const rows = alreadyPaidRows(items, checked, data.accounts, today, nowStamp())
    if (!rows.length) return onClose()
    setBusy(true)
    setFailed(false)
    try {
      await save('fixed_payments', rows)
      onClose()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      title={t('accounts.paid.title')}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t('accounts.paid.skip')}
          </Button>
          <Button variant="primary" loading={busy} onClick={() => void confirm()}>
            {t('accounts.paid.confirm')}
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted">{t('accounts.paid.lead')}</p>
      <div className="mt-3">
        <PaidChecklist items={items} checked={checked} onChange={setChecked} />
      </div>
      {failed ? (
        <div role="alert" className="mt-3">
          <StatusNote tone="danger">{t('common:states.saveError')}</StatusNote>
        </div>
      ) : null}
    </Dialog>
  )
}

export function AccountsEditor(props: EditorProps) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const { data, today } = useData()
  const { period } = useDashboard()
  const [askPaid, setAskPaid] = useState<DueItem[] | null>(null)
  const current = balances(data)
  const items = [...data.accounts].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name, f.locale))
  const unpaid = dueItems(data.fixed_expenses, data.fixed_payments, period, today).filter((i) => !i.paid)
  const spendable = data.accounts.filter(isSpendable)
  const total = spendable.reduce((s, a) => s + (current.get(a.id) ?? a.balanceCents), 0)
  const hasSavings = spendable.length < data.accounts.length

  return (
    <>
      <ListEditor
        {...props}
        items={items}
        listLabel={t('accounts.title')}
        addLabel={t('accounts.add')}
        empty={t('accounts.empty')}
        footer={spendable.length > 1 || (hasSavings && spendable.length > 0) ? { label: t(hasSavings ? 'accounts.totalSpendable' : 'accounts.total'), amount: f.signedMoney(total) } : undefined}
        renderRow={(a) => ({
          title: a.name,
          meta: `${t(`accounts.kinds.${a.kind}`)} · ${t('accounts.asOf', { date: f.date(todayIso(new Date(a.asOf))) })}`,
          amount: f.signedMoney(current.get(a.id) ?? a.balanceCents),
        })}
        renderForm={(slot) => <AccountForm {...slot} onFirstSaved={() => setAskPaid(unpaid.length ? unpaid : null)} />}
      />
      {askPaid ? <AlreadyPaidDialog items={askPaid} onClose={() => setAskPaid(null)} /> : null}
    </>
  )
}
