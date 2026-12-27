import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { balanceLink, defaultAccount, isSpendable } from '../../data/accounts'
import { useDashboard, useData } from '../../data/store'
import type { IncomeReceiptRow, IncomeRow } from '../../data/types'
import { useFormat } from '../../lib/format'
import { newId, nowStamp } from '../../lib/id'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { MoneyField, SelectField, TextField } from '../../ui/Field'
import { Panel } from '../../ui/layout'
import { StatusNote } from '../../ui/primitives'
import { minReceiptDate, validateAmount, validateNote, validateReceiptDate } from './forms'
import { useErrorText, useFormState } from './hooks'

const FORM_ID = 'receipt-form'

interface ReceiptDialogProps {
  source: IncomeRow
  receipt: IncomeReceiptRow | null
  onClose: () => void
}

function ReceiptDialog({ source, receipt, onClose }: ReceiptDialogProps) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const errorText = useErrorText()
  const { data, save, remove, today } = useData()
  const { period } = useDashboard()
  const bodyRef = useRef<HTMLDivElement>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [initialAccountId] = useState(() => receipt?.accountId ?? defaultAccount(data.accounts)?.id ?? '')
  const [accountId, setAccountId] = useState(initialAccountId)
  const accounts = data.accounts.filter((a) => isSpendable(a) || a.id === initialAccountId)
  const form = useFormState({
    amount: receipt ? f.amountInput(receipt.amountCents) : '',
    date: receipt?.receivedOn ?? today,
    note: receipt?.note ?? '',
  })

  useEffect(() => {
    bodyRef.current?.querySelector('input')?.focus()
  }, [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const amount = validateAmount(form.values.amount)
    const date = validateReceiptDate(form.values.date, today)
    const note = validateNote(form.values.note)
    if (!amount.ok || !date.ok || !note.ok) {
      form.setErrors({
        amount: amount.ok ? undefined : amount.error,
        date: date.ok ? undefined : date.error,
        note: note.ok ? undefined : note.error,
      })
      const first = !amount.ok ? 'amount' : !date.ok ? 'date' : 'note'
      bodyRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      return
    }
    const keepLink = receipt !== null && accountId === initialAccountId
    void form.run(async () => {
      await save('income_receipts', {
        id: receipt?.id ?? newId(),
        sourceId: source.id,
        amountCents: amount.value,
        receivedOn: date.value,
        note: note.value,
        ...(keepLink
          ? { accountId: receipt.accountId, balanceAt: receipt.balanceAt }
          : balanceLink(data.accounts, date.value, nowStamp(), { accountId: accountId || null, mode: 'manual' })),
      })
      onClose()
    })
  }

  const onDelete = () => {
    if (!receipt) return
    void form.run(async () => {
      await remove('income_receipts', receipt.id)
      onClose()
    })
  }

  return (
    <Dialog
      open
      title={receipt ? t('receipts.editTitle') : t('receipts.add')}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={form.busy}>
            {t('common:actions.cancel')}
          </Button>
          <Button variant="primary" type="submit" form={FORM_ID} loading={form.busy}>
            {receipt ? t('common:actions.save') : t('receipts.submitAdd')}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={submit}>
        <div ref={bodyRef} className="grid gap-4 pb-2">
          <p className="text-sm text-muted">{t('receipts.source', { name: source.name })}</p>
          <MoneyField label={t('receipts.amount')} placeholder="0,00" error={errorText(form.errors.amount)} {...form.bind('amount')} />
          <TextField
            type="date"
            label={t('receipts.date')}
            hint={t('receipts.dateHint', { from: f.date(period.start), to: f.date(period.end) })}
            min={minReceiptDate(today)}
            max={today}
            error={errorText(form.errors.date)}
            {...form.bind('date')}
          />
          {accounts.length > 1 ? (
            <SelectField
              label={t('receipts.account')}
              name="account"
              value={accountId}
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
              onChange={(e) => setAccountId(e.target.value)}
            />
          ) : null}
          <TextField
            label={t('receipts.note')}
            hint={t('receipts.noteHint')}
            autoComplete="off"
            error={errorText(form.errors.note)}
            {...form.bind('note')}
          />
          {form.failed ? (
            <div role="alert">
              <StatusNote tone="danger">{t('common:states.saveError')}</StatusNote>
            </div>
          ) : null}
          {receipt ? (
            <div className="border-t border-line pt-4">
              {confirmDelete ? (
                <div className="grid gap-3">
                  <p className="text-sm" role="alert">
                    {t('receipts.deleteConfirm')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="danger" icon={Trash2} loading={form.busy} onClick={onDelete}>
                      {t('receipts.deleteYes')}
                    </Button>
                    <Button onClick={() => setConfirmDelete(false)} disabled={form.busy}>
                      {t('receipts.deleteNo')}
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="danger" icon={Trash2} disabled={form.busy} onClick={() => setConfirmDelete(true)}>
                  {t('receipts.delete')}
                </Button>
              )}
            </div>
          ) : null}
        </div>
      </form>
    </Dialog>
  )
}

export function IncomeReceipts() {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const { data } = useData()
  const { period } = useDashboard()
  const [open, setOpen] = useState<{ source: IncomeRow; receipt: IncomeReceiptRow | null } | null>(null)

  const sources = data.income_sources
    .filter((s) => s.kind === 'irregular')
    .sort((a, b) => a.name.localeCompare(b.name, f.locale))
  if (sources.length === 0) return null

  return (
    <section>
      <h2 className="text-base font-semibold">{t('receipts.title')}</h2>
      <p className="mt-1 text-sm text-muted">{t('receipts.period', { from: f.date(period.start), to: f.date(period.end) })}</p>
      <div className="mt-3 grid gap-4">
        {sources.map((source) => {
          const receipts = data.income_receipts
            .filter((r) => r.sourceId === source.id && r.receivedOn >= period.start && r.receivedOn <= period.end)
            .sort((a, b) => b.receivedOn.localeCompare(a.receivedOn) || b.updatedAt.localeCompare(a.updatedAt))
          const received = receipts.reduce((s, r) => s + r.amountCents, 0)
          const diff = received - source.amountCents
          return (
            <div key={source.id}>
              <Panel className="overflow-hidden">
                <div className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium break-words">{source.name}</span>
                    <span className="text-right font-semibold num">{f.money(received)}</span>
                  </div>
                  <p className="text-sm text-muted">
                    {t('receipts.expected', { amount: f.money(source.amountCents) })}
                    {diff !== 0 ? ` · ${diff > 0 ? t('receipts.extra', { amount: f.money(diff) }) : t('receipts.missing', { amount: f.money(-diff) })}` : null}
                  </p>
                </div>
                {receipts.length === 0 ? (
                  <p className="border-t border-line px-4 py-3 text-sm text-muted">{t('receipts.none')}</p>
                ) : (
                  <ul className="divide-y divide-line border-t border-line" aria-label={t('receipts.listLabel', { name: source.name })}>
                    {receipts.map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => setOpen({ source, receipt: r })}
                          className="grid min-h-12 w-full grid-cols-[56px_minmax(0,1fr)_auto_16px] items-center gap-x-3 px-4 py-2 text-left text-sm hover:bg-accent-soft focus-visible:-outline-offset-2"
                        >
                          <span className="text-muted num">{f.dayMonth(r.receivedOn)}</span>
                          <span className={`min-w-0 break-words ${r.note ? '' : 'text-muted'}`}>{r.note || t('receipts.noNote')}</span>
                          <span className="text-right num">{f.money(r.amountCents)}</span>
                          <Pencil className="size-4 text-muted" aria-hidden />
                          <span className="sr-only">{t('common:actions.edit')}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
              <Button
                icon={Plus}
                className="mt-3"
                aria-label={t('receipts.addFor', { name: source.name })}
                onClick={() => setOpen({ source, receipt: null })}
              >
                {t('receipts.add')}
              </Button>
            </div>
          )
        })}
      </div>
      {open ? <ReceiptDialog source={open.source} receipt={open.receipt} onClose={() => setOpen(null)} /> : null}
    </section>
  )
}
