import { ArrowLeft, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { RecurringFrequency } from '../../core/recurring'
import { materializeRecurring } from '../../data/materialize'
import { useData } from '../../data/store'
import type { RecurringRow } from '../../data/types'
import { useCategoryName } from '../../lib/categories'
import { useFormat } from '../../lib/format'
import { newId, nowStamp } from '../../lib/id'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { ChoiceGroup, MoneyField, SelectField, TextField } from '../../ui/Field'
import { EmptyState, ErrorState, LoadingState, PageTitle, StatusNote } from '../../ui/primitives'
import {
  MAX_DESCRIPTION,
  maxExpenseDate,
  overlappingFixed,
  recurringState,
  resolveOccurrences,
  validateAmount,
  validateRecurring,
  type RecurringDraft,
} from './expenseHelpers'
import { useCategoryOptions, useFieldError } from './useExpenseTools'

const FREQUENCIES: readonly RecurringFrequency[] = ['weekly', 'monthly', 'yearly']
const FORM_ID = 'recurring-form'

function RecurringDialog({ rule, onClose }: { rule: RecurringRow | null; onClose: () => void }) {
  const { t } = useTranslation('expenses')
  const { data, today, save, remove } = useData()
  const f = useFormat()
  const categoryOptions = useCategoryOptions()
  const errorText = useFieldError()
  const bodyRef = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<RecurringDraft>(() => ({
    amount: rule ? f.amountInput(rule.amountCents) : '',
    description: rule?.description ?? '',
    categoryId: rule?.categoryId ?? '',
    frequency: rule?.frequency ?? 'monthly',
    startDate: rule?.startDate ?? today,
    endDate: rule?.endDate ?? '',
    active: rule?.active ?? true,
  }))
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null)
  const [saveError, setSaveError] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    bodyRef.current?.querySelector('input')?.focus()
  }, [])

  const errors = validateRecurring(draft, today)
  const shown = submitted ? errors : {}
  const draftAmount = validateAmount(draft.amount).cents
  const overlap = draftAmount === undefined ? undefined : overlappingFixed({ description: draft.description, amountCents: draftAmount }, data.fixed_expenses)
  const set = <K extends keyof RecurringDraft>(key: K, v: RecurringDraft[K]) => setDraft((d) => ({ ...d, [key]: v }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    setSaveError(false)
    const amount = validateAmount(draft.amount)
    const first = (['amount', 'description', 'categoryId', 'startDate', 'endDate'] as const).find((k) => errors[k])
    if (first || amount.cents === undefined) {
      if (first) bodyRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      return
    }
    const base = {
      id: rule?.id ?? newId(),
      amountCents: amount.cents,
      description: draft.description.trim(),
      categoryId: draft.categoryId,
      frequency: draft.frequency,
      startDate: draft.startDate,
      endDate: draft.endDate || null,
      active: draft.active,
    }
    const next: RecurringRow = { ...base, occurrences: resolveOccurrences(rule, base, today), updatedAt: nowStamp() }
    const due = materializeRecurring({ recurring_payments: [next], expenses: data.expenses }, today, nowStamp())
    setBusy('save')
    try {
      if (due.expenses.length) await save('expenses', due.expenses)
      await save('recurring_payments', due.recurring[0] ?? next)
      onClose()
    } catch {
      setSaveError(true)
      setBusy(null)
    }
  }

  async function onDelete() {
    if (!rule) return
    setBusy('delete')
    setSaveError(false)
    try {
      await remove('recurring_payments', rule.id)
      onClose()
    } catch {
      setSaveError(true)
      setBusy(null)
    }
  }

  return (
    <Dialog
      open
      title={rule ? t('recurring.form.editTitle') : t('recurring.form.addTitle')}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy !== null}>
            {t('common:actions.cancel')}
          </Button>
          <Button variant="primary" type="submit" form={FORM_ID} loading={busy === 'save'} disabled={busy === 'delete'}>
            {busy === 'save' ? t('common:states.saving') : rule ? t('recurring.form.submitEdit') : t('recurring.form.submitAdd')}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={(e) => void onSubmit(e)}>
        <div ref={bodyRef} className="grid gap-4 pb-2">
          <MoneyField
            label={t('recurring.form.amount')}
            name="amount"
            placeholder="0,00"
            value={draft.amount}
            onChange={(e) => set('amount', e.target.value)}
            error={errorText(shown.amount)}
          />
          <TextField
            label={t('recurring.form.description')}
            name="description"
            placeholder={t('recurring.form.descriptionPlaceholder')}
            maxLength={MAX_DESCRIPTION}
            autoComplete="off"
            value={draft.description}
            onChange={(e) => set('description', e.target.value)}
            error={errorText(shown.description)}
          />
          {overlap ? <StatusNote tone="warning">{t('recurring.overlapsFixed', { name: overlap.name })}</StatusNote> : null}
          <SelectField
            label={t('recurring.form.category')}
            name="categoryId"
            value={draft.categoryId}
            onChange={(e) => set('categoryId', e.target.value)}
            options={[{ value: '', label: t('recurring.form.pickCategory') }, ...categoryOptions]}
            error={errorText(shown.categoryId)}
          />
          <ChoiceGroup
            legend={t('recurring.form.frequency')}
            name="frequency"
            columns={3}
            value={draft.frequency}
            options={FREQUENCIES.map((value) => ({ value, label: t(`common:frequency.${value}`) }))}
            onChange={(v) => set('frequency', v)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={t('recurring.form.startDate')}
              name="startDate"
              type="date"
              max={maxExpenseDate(today)}
              value={draft.startDate}
              onChange={(e) => set('startDate', e.target.value)}
              hint={rule ? t('recurring.form.startHintEdit') : t('recurring.form.startHint')}
              error={errorText(shown.startDate)}
            />
            <TextField
              label={t('recurring.form.endDate')}
              name="endDate"
              type="date"
              min={draft.startDate || undefined}
              value={draft.endDate}
              onChange={(e) => set('endDate', e.target.value)}
              hint={t('recurring.form.endHint')}
              error={errorText(shown.endDate)}
            />
          </div>
          <div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
              <input
                type="checkbox"
                name="active"
                checked={draft.active}
                onChange={(e) => set('active', e.target.checked)}
                aria-describedby="recurring-active-hint"
                className="size-5 accent-[var(--c-accent)]"
              />
              {t('recurring.form.active')}
            </label>
            <p id="recurring-active-hint" className="text-sm text-muted">
              {t('recurring.form.activeHint')}
            </p>
          </div>
          {saveError ? (
            <div role="alert">
              <StatusNote tone="danger">{t('common:states.saveError')}</StatusNote>
            </div>
          ) : null}
          {rule ? (
            <div className="border-t border-line pt-4">
              {confirmDelete ? (
                <div className="grid gap-3">
                  <p className="text-sm" role="alert">
                    {t('recurring.form.deleteConfirm')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="danger" icon={Trash2} loading={busy === 'delete'} disabled={busy === 'save'} onClick={() => void onDelete()}>
                      {t('recurring.form.deleteYes')}
                    </Button>
                    <Button onClick={() => setConfirmDelete(false)} disabled={busy !== null}>
                      {t('recurring.form.deleteNo')}
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="danger" icon={Trash2} disabled={busy !== null} onClick={() => setConfirmDelete(true)}>
                  {t('recurring.form.delete')}
                </Button>
              )}
            </div>
          ) : null}
        </div>
      </form>
    </Dialog>
  )
}

export default function RecurringPage() {
  const { t } = useTranslation('expenses')
  const { data, status, reload } = useData()
  const f = useFormat()
  const categoryName = useCategoryName()
  const [editing, setEditing] = useState<{ rule: RecurringRow | null } | null>(null)

  if (status === 'loading') return <LoadingState />
  if (status === 'error') return <ErrorState onRetry={() => void reload()} />

  const rules = [...data.recurring_payments].sort(
    (a, b) => Number(b.active) - Number(a.active) || a.description.localeCompare(b.description, f.locale),
  )

  return (
    <div>
      <Link
        to="/expenses"
        className="-mb-2 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('recurring.back')}
      </Link>
      <PageTitle
        action={
          <Button variant="primary" icon={Plus} onClick={() => setEditing({ rule: null })}>
            {t('recurring.add')}
          </Button>
        }
      >
        {t('recurring.title')}
      </PageTitle>
      <p className="max-w-[60ch] pb-6 text-sm text-muted">{t('recurring.hint')}</p>

      {rules.length === 0 ? (
        <div className="border-t border-line">
          <EmptyState title={t('recurring.empty.title')}>{t('recurring.empty.hint')}</EmptyState>
        </div>
      ) : (
        <ul className="divide-y divide-line border-y border-line" aria-label={t('recurring.listLabel')}>
          {rules.map((r) => {
            const state = recurringState(r)
            const overlap = overlappingFixed(r, data.fixed_expenses)
            return (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setEditing({ rule: r })}
                  className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-3 text-left hover:bg-accent-soft"
                >
                  <span className="min-w-0">
                    <span className={`block truncate font-medium lg:whitespace-normal ${r.active ? '' : 'text-muted'}`}>{r.description}</span>
                    <span className="block text-sm text-muted">
                      {categoryName(r.categoryId)} · {t(`common:frequency.${r.frequency}`)}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-medium num">{f.money(r.amountCents)}</span>
                    <span className="block text-sm text-muted num">
                      {state.kind === 'next' ? t('recurring.next', { date: f.date(state.date) }) : t(`recurring.${state.kind}`)}
                    </span>
                  </span>
                  {overlap && r.active ? (
                    <span className="col-span-2 mt-1 flex items-start gap-1.5 text-sm text-warn">
                      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span>{t('recurring.overlapsFixed', { name: overlap.name })}</span>
                    </span>
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {editing ? <RecurringDialog rule={editing.rule} onClose={() => setEditing(null)} /> : null}
    </div>
  )
}
