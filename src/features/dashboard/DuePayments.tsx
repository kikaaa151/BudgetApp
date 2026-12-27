import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { dueItems, paymentId, type DueItem } from '../../core/cash'
import { defaultAccount } from '../../data/accounts'
import { fixedPaymentRow } from '../../data/payments'
import { useData } from '../../data/store'
import type { Dashboard } from '../../data/selectors'
import { useFormat } from '../../lib/format'
import { nowStamp } from '../../lib/id'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { SelectField } from '../../ui/Field'
import { EmptyState, Section, StatusNote } from '../../ui/primitives'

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
          options={data.accounts.map((a) => ({ value: a.id, label: a.name }))}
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

export function DuePayments({ d, className }: { d: Dashboard; className: string }) {
  const { t } = useTranslation('dashboard')
  const f = useFormat()
  const { data, today, save, remove } = useData()
  const [picking, setPicking] = useState<DueItem | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const items = d.cash?.items ?? dueItems(data.fixed_expenses, data.fixed_payments, d.period, today)
  const nameOf = (id: string) => data.fixed_expenses.find((x) => x.id === id)?.name ?? ''
  const unpaidCents = items.filter((i) => !i.paid).reduce((s, i) => s + i.amountCents, 0)

  const toggle = async (item: DueItem, paid: boolean) => {
    if (paid && data.accounts.length > 1) return setPicking(item)
    const id = paymentId(item.fixedId, item.dueDate)
    setBusy(id)
    setFailed(false)
    try {
      if (paid) await save('fixed_payments', fixedPaymentRow(item, data.accounts, today, nowStamp()))
      else await remove('fixed_payments', id)
    } catch {
      setFailed(true)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Section
      title={t('payments.title')}
      className={className}
      action={
        <Link to="/settings/budget" className="inline-flex min-h-11 items-center text-sm font-medium text-accent">
          {t('payments.edit')}
        </Link>
      }
    >
      {items.length === 0 ? (
        <EmptyState title={t('payments.empty')}>{t('payments.emptyHint')}</EmptyState>
      ) : (
        <>
          <ul className="divide-y divide-line" aria-label={t('payments.listLabel')}>
            {items.map((i) => {
              const id = paymentId(i.fixedId, i.dueDate)
              const name = nameOf(i.fixedId)
              return (
                <li key={id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 pt-2 pb-1">
                  <p className={`text-sm font-medium break-words ${i.paid ? 'text-muted' : ''}`}>{name}</p>
                  <p className={`text-right text-sm font-medium num ${i.paid ? 'text-muted' : ''}`}>{f.money(i.amountCents)}</p>
                  <p className="text-sm text-muted num">
                    {t('payments.due', { date: f.dayMonth(i.dueDate) })}
                    {i.overdue ? (
                      <>
                        {' · '}
                        <span className="font-medium text-warn">{t('payments.overdue')}</span>
                      </>
                    ) : null}
                  </p>
                  <label className="-mr-2 flex min-h-11 cursor-pointer items-center justify-end gap-2 rounded-sm px-2 text-sm hover:bg-accent-soft has-focus-visible:outline-2 has-focus-visible:outline-accent">
                    <input
                      type="checkbox"
                      className="size-5 accent-[var(--c-accent)] focus-visible:outline-none"
                      checked={i.paid}
                      disabled={busy === id}
                      aria-label={t('payments.paidFor', { name })}
                      onChange={(e) => void toggle(i, e.target.checked)}
                    />
                    <span aria-hidden>{t('payments.paid')}</span>
                  </label>
                </li>
              )
            })}
          </ul>
          <div className="flex justify-between gap-3 border-t border-line-strong pt-2 text-sm font-semibold" aria-live="polite">
            {unpaidCents > 0 ? (
              <>
                <span>{t('payments.unpaidTotal')}</span>
                <span className="text-right num">{f.money(unpaidCents)}</span>
              </>
            ) : (
              <StatusNote tone="ok">{t('payments.allPaid')}</StatusNote>
            )}
          </div>
        </>
      )}
      {failed ? (
        <div role="alert" className="mt-2">
          <StatusNote tone="danger">{t('common:states.saveError')}</StatusNote>
        </div>
      ) : null}
      {picking ? <AccountPicker item={picking} name={nameOf(picking.fixedId)} onClose={() => setPicking(null)} /> : null}
    </Section>
  )
}
