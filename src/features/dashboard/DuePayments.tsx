import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { dueItems, paymentId, type DueItem } from '../../core/cash'
import { defaultAccount, spendableAccounts } from '../../data/accounts'
import { fixedPaymentRow } from '../../data/payments'
import { useData } from '../../data/store'
import type { Dashboard } from '../../data/selectors'
import { useFormat } from '../../lib/format'
import { nowStamp } from '../../lib/id'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { SelectField } from '../../ui/Field'
import { Disclosure } from '../../ui/layout'
import { EmptyState, StatusNote } from '../../ui/primitives'
import { ActionLink, DashSection } from './DashSection'

function AccountPicker({ item, name, onClose }: { item: DueItem; name: string; onClose: () => void }) {
  const { t } = useTranslation('dashboard')
  const f = useFormat()
  const { data, today, save } = useData()
  const [accountId, setAccountId] = useState(defaultAccount(data.accounts)?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const confirm = async () => {
    setBusy(true)
    setFailed(false)
    try {
      await save('fixed_payments', fixedPaymentRow(item, data.accounts, today, nowStamp(), { accountId }))
      onClose()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      title={t('payments.pickTitle', { name })}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t('common:actions.cancel')}
          </Button>
          <Button variant="primary" loading={busy} onClick={() => void confirm()}>
            {t('payments.markPaid')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 pb-2">
        <p className="text-sm text-muted num">{t('payments.pickLead', { amount: f.money(item.amountCents), date: f.date(item.dueDate) })}</p>
        <SelectField
          label={t('payments.paidFrom')}
          value={accountId}
          options={spendableAccounts(data.accounts).map((a) => ({ value: a.id, label: a.name }))}
          onChange={(e) => setAccountId(e.target.value)}
        />
        {failed ? (
          <div role="alert">
            <StatusNote tone="danger">{t('common:states.saveError')}</StatusNote>
          </div>
        ) : null}
      </div>
    </Dialog>
  )
}

interface RowProps {
  item: DueItem
  name: string
  busy: boolean
  onToggle: (item: DueItem, paid: boolean) => void
}

function PaymentRow({ item, name, busy, onToggle }: RowProps) {
  const { t } = useTranslation('dashboard')
  const f = useFormat()
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2">
      <span className={`truncate text-sm font-medium ${item.paid ? 'text-muted' : ''}`} title={name}>
        {name}
      </span>
      <span className={`text-right text-sm font-medium num ${item.paid ? 'text-muted' : ''}`}>{f.money(item.amountCents)}</span>
      <span className="text-sm text-muted num">
        {t('payments.due', { date: f.dayMonth(item.dueDate) })}
        {item.overdue && !item.paid ? (
          <>
            {' · '}
            <span className="font-medium text-warn">{t('payments.overdue')}</span>
          </>
        ) : null}
      </span>
      <label className="-mr-2 flex min-h-11 cursor-pointer items-center justify-end gap-2 rounded-sm px-2 text-sm hover:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-accent">
        <input
          type="checkbox"
          className="size-5 accent-[var(--c-accent)] focus-visible:outline-none"
          checked={item.paid}
          disabled={busy}
          aria-label={t('payments.paidFor', { name })}
          onChange={(e) => onToggle(item, e.target.checked)}
        />
        <span aria-hidden>{t('payments.paid')}</span>
      </label>
    </li>
  )
}

export function DuePayments({ d, className }: { d: Dashboard; className: string }) {
  const { t } = useTranslation('dashboard')
  const f = useFormat()
  const { data, today, save, remove } = useData()
  const [picking, setPicking] = useState<DueItem | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  // Items ticked in this visit stay in place so the change is visible and can be undone.
  const [touched, setTouched] = useState<ReadonlySet<string>>(() => new Set())
  const items = d.cash?.items ?? dueItems(data.fixed_expenses, data.fixed_payments, d.period, today)
  const nameOf = (id: string) => data.fixed_expenses.find((x) => x.id === id)?.name ?? ''
  const keyOf = (i: DueItem) => paymentId(i.fixedId, i.dueDate)
  const open = items.filter((i) => !i.paid || touched.has(keyOf(i)))
  const paid = items.filter((i) => i.paid && !touched.has(keyOf(i)))
  const unpaidCents = items.filter((i) => !i.paid).reduce((s, i) => s + i.amountCents, 0)

  const toggle = async (item: DueItem, isPaid: boolean) => {
    const id = keyOf(item)
    setTouched((prev) => new Set(prev).add(id))
    if (isPaid && spendableAccounts(data.accounts).length > 1) return setPicking(item)
    setBusy(id)
    setFailed(false)
    try {
      if (isPaid) await save('fixed_payments', fixedPaymentRow(item, data.accounts, today, nowStamp()))
      else await remove('fixed_payments', id)
    } catch {
      setFailed(true)
    } finally {
      setBusy(null)
    }
  }
  const row = (i: DueItem) => {
    const id = keyOf(i)
    return <PaymentRow key={id} item={i} name={nameOf(i.fixedId)} busy={busy === id} onToggle={(item, v) => void toggle(item, v)} />
  }

  return (
    <DashSection
      title={t('payments.title')}
      className={className}
      action={<ActionLink to="/settings/fixed">{t('payments.edit')}</ActionLink>}
      footer={
        d.cash ? (
          <>
            <span className="py-1 num">{t('payments.balance', { amount: f.signedMoney(d.cash.totalBalanceCents) })}</span>
            {d.cash.savingsBalanceCents > 0 ? (
              <span className="py-1 text-muted num">{t('payments.savingsBalance', { amount: f.money(d.cash.savingsBalanceCents) })}</span>
            ) : null}
          </>
        ) : (
          <ActionLink to="/settings/accounts">{t('cash.enterBalance')}</ActionLink>
        )
      }
    >
      {items.length === 0 ? (
        <div className="px-4">
          <EmptyState title={t('payments.empty')}>{t('payments.emptyHint')}</EmptyState>
        </div>
      ) : (
        <>
          {open.length ? (
            <ul className="divide-y divide-line" aria-label={t('payments.listLabel')}>
              {open.map(row)}
            </ul>
          ) : null}
          <div className={`flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-sm ${open.length ? 'border-t border-line' : ''}`} aria-live="polite">
            {unpaidCents > 0 ? (
              <>
                <span className="font-semibold">{t('payments.unpaidTotal')}</span>
                <span className="text-right font-semibold num">{f.money(unpaidCents)}</span>
              </>
            ) : (
              <StatusNote tone="ok">{t('payments.allPaid')}</StatusNote>
            )}
          </div>
          {paid.length ? (
            <div className="border-t border-line px-4">
              <Disclosure summary={t('payments.paidSection', { count: paid.length })}>
                <ul className="-mx-4 divide-y divide-line border-t border-line" aria-label={t('payments.paidListLabel')}>
                  {paid.map(row)}
                </ul>
              </Disclosure>
            </div>
          ) : null}
        </>
      )}
      {failed ? (
        <div role="alert" className="border-t border-line px-4 py-2">
          <StatusNote tone="danger">{t('common:states.saveError')}</StatusNote>
        </div>
      ) : null}
      {picking ? <AccountPicker item={picking} name={nameOf(picking.fixedId)} onClose={() => setPicking(null)} /> : null}
    </DashSection>
  )
}
