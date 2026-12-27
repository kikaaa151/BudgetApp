import { Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Classification } from '../../ai/classifier'
import { balanceLink, defaultAccount, isSpendable } from '../../data/accounts'
import { useData } from '../../data/store'
import type { ExpenseRow } from '../../data/types'
import { useCategoryName } from '../../lib/categories'
import { useFormat } from '../../lib/format'
import { newId, nowStamp } from '../../lib/id'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { ChoiceGroup, MoneyField, SelectField, TextField } from '../../ui/Field'
import { StatusNote } from '../../ui/primitives'
import { MAX_DESCRIPTION, maxExpenseDate, validateExpense, type ExpenseDraft } from './expenseHelpers'
import { useCategoryClassifier, useCategoryOptions, useFieldError } from './useExpenseTools'

export interface ExpenseDialogProps {
  expense: ExpenseRow | null
  onClose: () => void
}

const FORM_ID = 'expense-form'
const DEBOUNCE_MS = 250
const FIELD_NAMES: Record<keyof ExpenseDraft, string> = { amount: 'amount', description: 'description', categoryId: 'category', date: 'date' }

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), ms)
    return () => window.clearTimeout(timer)
  }, [value, ms])
  return debounced
}

export default function ExpenseDialog({ expense, onClose }: ExpenseDialogProps) {
  const { t } = useTranslation('expenses')
  const { data, today, save, remove } = useData()
  const f = useFormat()
  const categoryName = useCategoryName()
  const categoryOptions = useCategoryOptions()
  const classifier = useCategoryClassifier()
  const errorText = useFieldError()
  const bodyRef = useRef<HTMLDivElement>(null)

  const [draft, setDraft] = useState<ExpenseDraft>(() => ({
    amount: expense ? f.amountInput(expense.amountCents) : '',
    description: expense?.description ?? '',
    categoryId: expense?.categoryId ?? null,
    date: expense?.spentOn ?? today,
  }))
  const [manual, setManual] = useState(Boolean(expense))
  const [confirmed, setConfirmed] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null)
  const [saveError, setSaveError] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [initialAccountId] = useState(() => expense?.accountId ?? defaultAccount(data.accounts)?.id ?? '')
  const [accountId, setAccountId] = useState(initialAccountId)
  const accounts = data.accounts.filter((a) => isSpendable(a) || a.id === initialAccountId)

  useEffect(() => {
    bodyRef.current?.querySelector('input')?.focus()
  }, [])

  const debouncedDescription = useDebounced(draft.description, DEBOUNCE_MS)
  const suggestion = useMemo<Classification | null>(() => {
    const text = debouncedDescription.trim()
    if (text.length < 2) return null
    const result = classifier.classify(text)
    return result && data.categories.some((c) => c.id === result.categoryId) ? result : null
  }, [classifier, debouncedDescription, data.categories])

  const categoryId = manual ? draft.categoryId : (suggestion?.categoryId ?? draft.categoryId)
  const { errors, value } = validateExpense({ ...draft, categoryId }, today)
  const shown = submitted ? errors : {}

  const choices = suggestion?.needsConfirmation
    ? [suggestion.categoryId, ...suggestion.alternatives.map((a) => a.categoryId)].slice(0, 3)
    : []
  const showQuestion = choices.length > 1 && (!manual || confirmed)
  const orList = useMemo(() => new Intl.ListFormat(f.locale, { type: 'disjunction' }), [f.locale])

  const set = <K extends keyof ExpenseDraft>(key: K, v: ExpenseDraft[K]) => setDraft((d) => ({ ...d, [key]: v }))
  const pick = (id: string, fromQuestion = false) => {
    setDraft((d) => ({ ...d, categoryId: id }))
    setManual(true)
    setConfirmed(fromQuestion)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    setSaveError(false)
    if (!value) {
      const first = (Object.keys(FIELD_NAMES) as (keyof ExpenseDraft)[]).find((k) => errors[k])
      if (first) bodyRef.current?.querySelector<HTMLElement>(`[name="${FIELD_NAMES[first]}"]`)?.focus()
      return
    }
    setBusy('save')
    const keepLink = expense !== null && accountId === initialAccountId
    try {
      await save('expenses', {
        id: expense?.id ?? newId(),
        ...value,
        source: expense?.source ?? 'manual',
        recurringId: expense?.recurringId ?? null,
        importHash: expense?.importHash ?? null,
        ...(keepLink
          ? { accountId: expense.accountId, balanceAt: expense.balanceAt }
          : balanceLink(data.accounts, value.spentOn, nowStamp(), { accountId: accountId || null, mode: 'manual' })),
      })
      const top = value.description ? classifier.classify(value.description) : null
      const changed = !expense || expense.description !== value.description || expense.categoryId !== value.categoryId
      if (top && changed && (top.categoryId !== value.categoryId || (confirmed && top.needsConfirmation))) {
        await save('classifier_corrections', { id: newId(), description: value.description, categoryId: value.categoryId })
      }
      onClose()
    } catch {
      setSaveError(true)
      setBusy(null)
    }
  }

  async function onDelete() {
    if (!expense) return
    setBusy('delete')
    setSaveError(false)
    try {
      await remove('expenses', expense.id)
      onClose()
    } catch {
      setSaveError(true)
      setBusy(null)
    }
  }

  return (
    <Dialog
      open
      title={expense ? t('form.editTitle') : t('form.addTitle')}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy !== null}>
            {t('common:actions.cancel')}
          </Button>
          <Button variant="primary" type="submit" form={FORM_ID} loading={busy === 'save'} disabled={busy === 'delete'}>
            {busy === 'save' ? t('common:states.saving') : expense ? t('form.submitEdit') : t('form.submitAdd')}
          </Button>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={(e) => void onSubmit(e)}>
        <div ref={bodyRef} className="grid gap-4 pb-2">
          {expense?.source === 'recurring' ? <StatusNote tone="info">{t('form.fromRecurring')}</StatusNote> : null}
          <MoneyField
            large
            label={t('form.amount')}
            name="amount"
            placeholder="0,00"
            value={draft.amount}
            onChange={(e) => set('amount', e.target.value)}
            error={errorText(shown.amount)}
          />
          <div className="grid gap-1">
            <TextField
              label={t('form.description')}
              name="description"
              placeholder={t('form.descriptionPlaceholder')}
              maxLength={MAX_DESCRIPTION}
              autoComplete="off"
              value={draft.description}
              onChange={(e) => set('description', e.target.value)}
              error={errorText(shown.description)}
            />
            <div aria-live="polite">
              {suggestion ? (
                <p className="text-sm text-muted" data-testid="category-suggestion">
                  {t('form.suggested')} <span className="font-medium text-text">{categoryName(suggestion.categoryId)}</span>{' '}
                  {t('form.confidence', { pct: f.pct(Math.round(suggestion.confidence * 100)) })}
                </p>
              ) : null}
            </div>
            {showQuestion ? (
              <div className="grid gap-2 pt-2">
                <p className="text-sm font-medium" id="expense-confirm-question">
                  {t('form.confirmQuestion', { options: orList.format(choices.map(categoryName)) })}
                </p>
                <div className="flex flex-wrap gap-2" role="group" aria-labelledby="expense-confirm-question">
                  {choices.map((id) => {
                    const active = confirmed && categoryId === id
                    return (
                      <Button
                        key={id}
                        aria-pressed={active}
                        className={`text-sm ${active ? 'border-accent bg-accent-soft' : ''}`}
                        onClick={() => pick(id, true)}
                      >
                        {categoryName(id)}
                      </Button>
                    )
                  })}
                </div>
                {!confirmed ? <p className="text-sm text-muted">{t('form.pickHint')}</p> : null}
              </div>
            ) : null}
          </div>
          <ChoiceGroup
            legend={t('form.category')}
            name="category"
            value={categoryId}
            options={categoryOptions}
            onChange={(id) => pick(id)}
            error={errorText(shown.categoryId)}
          />
          <TextField
            label={t('form.date')}
            name="date"
            type="date"
            max={maxExpenseDate(today)}
            value={draft.date}
            onChange={(e) => set('date', e.target.value)}
            error={errorText(shown.date)}
          />
          {accounts.length > 1 ? (
            <SelectField
              label={t('form.account')}
              name="account"
              value={accountId}
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
              onChange={(e) => setAccountId(e.target.value)}
            />
          ) : null}
          {saveError ? (
            <div role="alert">
              <StatusNote tone="danger">{t('common:states.saveError')}</StatusNote>
            </div>
          ) : null}
          {expense ? (
            <div className="border-t border-line pt-4">
              {confirmDelete ? (
                <div className="grid gap-3">
                  <p className="text-sm" role="alert">
                    {t('form.deleteConfirm')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="danger" icon={Trash2} loading={busy === 'delete'} disabled={busy === 'save'} onClick={() => void onDelete()}>
                      {t('form.deleteYes')}
                    </Button>
                    <Button onClick={() => setConfirmDelete(false)} disabled={busy !== null}>
                      {t('form.deleteNo')}
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="danger" icon={Trash2} disabled={busy !== null} onClick={() => setConfirmDelete(true)}>
                  {t('form.delete')}
                </Button>
              )}
            </div>
          ) : null}
        </div>
      </form>
    </Dialog>
  )
}
