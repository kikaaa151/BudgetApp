import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../data/store'
import type { GoalRow } from '../../data/types'
import { useFormat } from '../../lib/format'
import { newId } from '../../lib/id'
import { MoneyField, TextField } from '../../ui/Field'
import { validateAmount, validateName, validateSaved, validateTargetDate } from './forms'
import { useErrorText, useFormState, useReportDirty } from './hooks'
import { EntryForm, ListEditor, type EditorProps, type FormSlot } from './ListEditor'

function GoalForm({ item, close, onDirty, kind }: FormSlot<GoalRow> & { kind: GoalRow['kind'] }) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const errorText = useErrorText()
  const { save, remove, today } = useData()
  const form = useFormState({
    name: item?.name ?? '',
    target: item ? f.amountInput(item.targetCents) : '',
    date: item?.targetDate ?? '',
    saved: item?.savedCents ? f.amountInput(item.savedCents) : '',
  })
  useReportDirty(onDirty, form.dirty)
  const isGoal = kind === 'goal'

  const submit = () => {
    const name = isGoal ? validateName(form.values.name) : ({ ok: true, value: t('goals.reserveName') } as const)
    const target = validateAmount(form.values.target)
    const date = isGoal ? validateTargetDate(form.values.date, today) : ({ ok: true, value: null } as const)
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
        kind,
        name: name.value,
        targetCents: target.value,
        savedCents: saved.value,
        targetDate: date.value,
        reserveMonths: item?.reserveMonths ?? null,
      })
      close()
    })
  }

  const prefix = isGoal ? 'goals.goal' : 'goals.reserve'
  return (
    <EntryForm
      title={item ? t(`${prefix}.editTitle`) : t(`${prefix}.add`)}
      submitLabel={item ? t('common:actions.save') : t(`${prefix}.add`)}
      busy={form.busy}
      failed={form.failed}
      onSubmit={submit}
      onCancel={close}
      onDelete={
        item
          ? () =>
              void form.run(async () => {
                await remove('goals', item.id)
                close()
              })
          : undefined
      }
    >
      {isGoal ? (
        <TextField
          label={t('goals.goal.name')}
          placeholder={t('goals.goal.namePlaceholder')}
          error={errorText(form.errors.name)}
          {...form.bind('name')}
        />
      ) : null}
      <MoneyField
        label={t(`${prefix}.target`)}
        hint={isGoal ? undefined : t('goals.reserve.targetHint')}
        error={errorText(form.errors.target)}
        {...form.bind('target')}
      />
      {isGoal ? (
        <TextField
          type="date"
          label={t('goals.goal.date')}
          hint={t('goals.goal.dateHint')}
          min={today}
          error={errorText(form.errors.date)}
          {...form.bind('date')}
        />
      ) : null}
      <MoneyField label={t('goals.saved')} hint={t('goals.savedHint')} error={errorText(form.errors.saved)} {...form.bind('saved')} />
    </EntryForm>
  )
}

export function GoalsEditor({ onDraftChange, level = 3 }: Pick<EditorProps, 'onDraftChange'> & { level?: 2 | 3 }) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const { data } = useData()
  const [reserveDirty, setReserveDirty] = useState(false)
  const [goalsDirty, setGoalsDirty] = useState(false)
  const onReserveDraft = useCallback((d: boolean) => setReserveDirty(d), [])
  const onGoalsDraft = useCallback((d: boolean) => setGoalsDirty(d), [])
  useEffect(() => {
    onDraftChange?.(reserveDirty || goalsDirty)
  }, [onDraftChange, reserveDirty, goalsDirty])

  const reserves = data.goals.filter((g) => g.kind === 'reserve')
  const goals = data.goals
    .filter((g) => g.kind === 'goal')
    .sort((a, b) => (a.targetDate ?? '9999').localeCompare(b.targetDate ?? '9999') || a.name.localeCompare(b.name, f.locale))
  const Heading = level === 2 ? 'h2' : 'h3'
  const savedText = (g: GoalRow) => t('goals.savedOf', { saved: f.money(g.savedCents), target: f.money(g.targetCents) })

  return (
    <div className="grid gap-8">
      <div>
        <Heading className="text-base font-semibold">{t('goals.reserve.title')}</Heading>
        <p className="mt-1 mb-2 text-sm text-muted">{t('goals.reserve.lead')}</p>
        <ListEditor
          items={reserves}
          listLabel={t('goals.reserve.title')}
          addLabel={t('goals.reserve.add')}
          canAdd={reserves.length === 0}
          onDraftChange={onReserveDraft}
          renderRow={(g) => ({ title: g.name, meta: savedText(g), amount: f.money(g.targetCents) })}
          renderForm={(slot) => <GoalForm {...slot} kind="reserve" />}
        />
      </div>
      <div>
        <Heading className="text-base font-semibold">{t('goals.goal.title')}</Heading>
        <p className="mt-1 mb-2 text-sm text-muted">{t('goals.goal.lead')}</p>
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
          renderForm={(slot) => <GoalForm {...slot} kind="goal" />}
        />
      </div>
    </div>
  )
}
