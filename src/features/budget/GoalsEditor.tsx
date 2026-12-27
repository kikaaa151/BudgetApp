import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { RESERVE_MONTH_OPTIONS, reserveTargetCents, type ReserveMonths } from '../../core/savings'
import { useDashboard, useData } from '../../data/store'
import type { GoalRow } from '../../data/types'
import { useFormat } from '../../lib/format'
import { newId } from '../../lib/id'
import { ChoiceGroup, MoneyField, TextField } from '../../ui/Field'
import { validateAmount, validateName, validateSaved, validateTargetDate } from './forms'
import { useErrorText, useFormState, useReportDirty } from './hooks'
import { EntryForm, ListEditor, type EditorProps, type FormSlot } from './ListEditor'

type ReserveChoice = `${ReserveMonths}` | 'custom'

function useDeleteGoal(item: GoalRow | null, run: (action: () => Promise<void>) => Promise<void>, close: () => void) {
  const { remove } = useData()
  return item
    ? () =>
        void run(async () => {
          await remove('goals', item.id)
          close()
        })
    : undefined
}

function GoalForm({ item, close, onDirty }: FormSlot<GoalRow>) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const errorText = useErrorText()
  const { save, today } = useData()
  const form = useFormState({
    name: item?.name ?? '',
    target: item ? f.amountInput(item.targetCents) : '',
    date: item?.targetDate ?? '',
    saved: item?.savedCents ? f.amountInput(item.savedCents) : '',
  })
  useReportDirty(onDirty, form.dirty)
  const onDelete = useDeleteGoal(item, form.run, close)

  const submit = () => {
    const name = validateName(form.values.name)
    const target = validateAmount(form.values.target)
    const date = validateTargetDate(form.values.date, today)
    const saved = validateSaved(form.values.saved, target.ok ? target.value : null)
    if (!name.ok || !target.ok || !date.ok || !saved.ok) {
      form.setErrors({
        name: name.ok ? undefined : name.error,
        target: target.ok ? undefined : target.error,
        date: date.ok ? undefined : date.error,
        saved: saved.ok ? undefined : saved.error,
      })
      return
    }
    void form.run(async () => {
      await save('goals', {
        id: item?.id ?? newId(),
        kind: 'goal',
        name: name.value,
        targetCents: target.value,
        savedCents: saved.value,
        targetDate: date.value,
        reserveMonths: null,
      })
      close()
    })
  }

  return (
    <EntryForm
      title={item ? t('goals.goal.editTitle') : t('goals.goal.add')}
      submitLabel={item ? t('common:actions.save') : t('goals.goal.add')}
      busy={form.busy}
      failed={form.failed}
      onSubmit={submit}
      onCancel={close}
      onDelete={onDelete}
    >
      <TextField
        label={t('goals.goal.name')}
        placeholder={t('goals.goal.namePlaceholder')}
        error={errorText(form.errors.name)}
        {...form.bind('name')}
      />
      <MoneyField label={t('goals.goal.target')} error={errorText(form.errors.target)} {...form.bind('target')} />
      <TextField
        type="date"
        label={t('goals.goal.date')}
        hint={t('goals.goal.dateHint')}
        min={today}
        error={errorText(form.errors.date)}
        {...form.bind('date')}
      />
      <MoneyField label={t('goals.saved')} hint={t('goals.savedHint')} error={errorText(form.errors.saved)} {...form.bind('saved')} />
    </EntryForm>
  )
}

function OptionLabel({ title, note, amount }: { title: string; note?: string; amount: string }) {
  return (
    <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-3 py-2">
      <span>
        {title}
        {note ? <span className="font-normal text-muted"> · {note}</span> : null}
      </span>
      <span className="text-right num">{amount}</span>
    </span>
  )
}

function ReserveForm({ item, close, onDirty, savedDefaultCents = 0 }: FormSlot<GoalRow> & { savedDefaultCents?: number }) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const errorText = useErrorText()
  const { save } = useData()
  const { essentialMonthlyCents: essential, recommendedReserveMonths: recommended } = useDashboard()
  const prefill = !item?.savedCents && savedDefaultCents > 0
  const initialSize: ReserveChoice = item ? (item.reserveMonths ? `${item.reserveMonths}` : 'custom') : (`${recommended}` as ReserveChoice)
  const form = useFormState({
    size: initialSize,
    target: item && !item.reserveMonths ? f.amountInput(item.targetCents) : '',
    saved: item?.savedCents ? f.amountInput(item.savedCents) : prefill ? f.amountInput(savedDefaultCents) : '',
  })
  useReportDirty(onDirty, form.dirty)
  const onDelete = useDeleteGoal(item, form.run, close)
  const size = form.values.size
  const custom = size === 'custom'

  const options: { value: ReserveChoice; label: ReactNode }[] = [
    ...RESERVE_MONTH_OPTIONS.map((m) => ({
      value: `${m}` as ReserveChoice,
      label: (
        <OptionLabel
          title={t('goals.reserve.months', { count: m })}
          note={m === recommended ? t('goals.reserve.recommended') : undefined}
          amount={f.money(reserveTargetCents(essential, m))}
        />
      ),
    })),
    { value: 'custom', label: t('goals.reserve.custom') },
  ]

  const submit = () => {
    const months = custom ? null : (Number(size) as ReserveMonths)
    const target = months ? ({ ok: true, value: reserveTargetCents(essential, months) } as const) : validateAmount(form.values.target)
    const saved = validateSaved(form.values.saved, !months && target.ok ? target.value : null)
    if (!target.ok || !saved.ok) {
      form.setErrors({ target: target.ok ? undefined : target.error, saved: saved.ok ? undefined : saved.error })
      return
    }
    void form.run(async () => {
      await save('goals', {
        id: item?.id ?? newId(),
        kind: 'reserve',
        name: item?.name ?? t('goals.reserveName'),
        targetCents: target.value,
        savedCents: saved.value,
        targetDate: null,
        reserveMonths: months,
      })
      close()
    })
  }

  return (
    <EntryForm
      title={item ? t('goals.reserve.editTitle') : t('goals.reserve.add')}
      submitLabel={item ? t('common:actions.save') : t('goals.reserve.add')}
      busy={form.busy}
      failed={form.failed}
      onSubmit={submit}
      onCancel={close}
      onDelete={onDelete}
    >
      <div className="grid gap-1">
        <ChoiceGroup<ReserveChoice>
          legend={t('goals.reserve.size')}
          name="reserve-size"
          columns={1}
          value={size}
          options={options}
          onChange={(v) => form.setField('size', v)}
        />
        <p className="text-sm text-muted">{t('goals.reserve.essentialHint', { amount: f.money(essential) })}</p>
      </div>
      {custom ? <MoneyField label={t('goals.reserve.target')} error={errorText(form.errors.target)} {...form.bind('target')} /> : null}
      <MoneyField
        label={t('goals.saved')}
        hint={prefill ? t('goals.prefilled') : t('goals.savedHint')}
        error={errorText(form.errors.saved)}
        {...form.bind('saved')}
      />
    </EntryForm>
  )
}

export function GoalsEditor({
  onDraftChange,
  level = 3,
  reserveSavedDefaultCents = 0,
}: Pick<EditorProps, 'onDraftChange'> & { level?: 2 | 3; reserveSavedDefaultCents?: number }) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const d = useDashboard()
  const [reserveDirty, setReserveDirty] = useState(false)
  const [goalsDirty, setGoalsDirty] = useState(false)
  const onReserveDraft = useCallback((dirty: boolean) => setReserveDirty(dirty), [])
  const onGoalsDraft = useCallback((dirty: boolean) => setGoalsDirty(dirty), [])
  useEffect(() => {
    onDraftChange?.(reserveDirty || goalsDirty)
  }, [onDraftChange, reserveDirty, goalsDirty])

  const reserves = d.goals.filter((g) => g.kind === 'reserve')
  const goals = d.goals
    .filter((g) => g.kind === 'goal')
    .sort((a, b) => (a.targetDate ?? '9999').localeCompare(b.targetDate ?? '9999') || a.name.localeCompare(b.name, f.locale))
  const Heading = level === 2 ? 'h2' : 'h3'
  const savedText = (g: GoalRow) => t('goals.savedOf', { saved: f.money(g.savedCents), target: f.money(g.targetCents) })

  return (
    <div className="grid gap-8">
      <section>
        <Heading className="mb-2 text-base font-semibold">{t('goals.reserve.title')}</Heading>
        <ListEditor
          items={reserves}
          listLabel={t('goals.reserve.title')}
          addLabel={t('goals.reserve.add')}
          canAdd={reserves.length === 0}
          onDraftChange={onReserveDraft}
          renderRow={(g) => ({
            title: g.reserveMonths ? t('goals.reserve.monthsMeta', { count: g.reserveMonths }) : t('goals.reserve.custom'),
            meta: savedText(g),
            amount: f.money(g.targetCents),
          })}
          renderForm={(slot) => <ReserveForm {...slot} savedDefaultCents={reserveSavedDefaultCents} />}
        />
      </section>
      <section>
        <Heading className="mb-2 text-base font-semibold">{t('goals.goal.title')}</Heading>
        <ListEditor
          items={goals}
          listLabel={t('goals.goal.title')}
          addLabel={t('goals.goal.add')}
          onDraftChange={onGoalsDraft}
          renderRow={(g) => ({
            title: g.name,
            meta: g.targetDate ? `${savedText(g)} · ${t('goals.until', { date: f.date(g.targetDate) })}` : savedText(g),
            amount: f.money(g.targetCents),
          })}
          renderForm={(slot) => <GoalForm {...slot} />}
        />
      </section>
    </div>
  )
}
