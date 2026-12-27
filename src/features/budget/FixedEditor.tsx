import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { monthlyFixed } from '../../core/budget'
import type { Frequency } from '../../core/types'
import { useData } from '../../data/store'
import type { FixedRow } from '../../data/types'
import { useFormat } from '../../lib/format'
import { newId } from '../../lib/id'
import { ChoiceGroup, MoneyField, SelectField, TextField } from '../../ui/Field'
import { DUE_DAYS, dueDateSample, MONTHS, validateAmount, validateName } from './forms'
import { useErrorText, useFormState, useReportDirty } from './hooks'
import { EntryForm, ListEditor, type EditorProps, type FormSlot } from './ListEditor'

const FREQUENCIES: readonly Frequency[] = ['monthly', 'yearly']

function FixedForm({ item, close, onDirty }: FormSlot<FixedRow>) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const errorText = useErrorText()
  const { save, remove } = useData()
  const form = useFormState({
    name: item?.name ?? '',
    amount: item ? f.amountInput(item.amountCents) : '',
    frequency: item?.frequency ?? ('monthly' as Frequency),
    dueDay: String(item?.dueDay ?? 1),
    dueMonth: String(item?.dueMonth ?? 1),
  })
  useReportDirty(onDirty, form.dirty)
  const groupName = useId()
  const frequency = form.values.frequency
  const dueDay = Number(form.values.dueDay)
  const monthName = useMemo(() => new Intl.DateTimeFormat(f.locale, { month: 'long', timeZone: 'UTC' }), [f.locale])

  const submit = () => {
    const name = validateName(form.values.name)
    const amount = validateAmount(form.values.amount)
    if (!name.ok || !amount.ok) {
      form.setErrors({ name: name.ok ? undefined : name.error, amount: amount.ok ? undefined : amount.error })
      return
    }
    void form.run(async () => {
      await save('fixed_expenses', {
        id: item?.id ?? newId(),
        name: name.value,
        amountCents: amount.value,
        frequency,
        dueDay,
        dueMonth: frequency === 'yearly' ? Number(form.values.dueMonth) : null,
      })
      close()
    })
  }

  return (
    <EntryForm
      title={item ? t('fixed.editTitle') : t('fixed.add')}
      submitLabel={item ? t('common:actions.save') : t('fixed.add')}
      busy={form.busy}
      failed={form.failed}
      onSubmit={submit}
      onCancel={close}
      onDelete={
        item
          ? () =>
              void form.run(async () => {
                await remove('fixed_expenses', item.id)
                close()
              })
          : undefined
      }
    >
      <TextField label={t('fixed.name')} placeholder={t('fixed.namePlaceholder')} error={errorText(form.errors.name)} {...form.bind('name')} />
      <ChoiceGroup
        legend={t('fixed.frequency')}
        name={groupName}
        value={frequency}
        options={FREQUENCIES.map((value) => ({ value, label: t(`common:frequency.${value}`) }))}
        onChange={(value) => form.setField('frequency', value)}
      />
      <MoneyField
        label={t(`fixed.amount.${frequency}`)}
        hint={frequency === 'yearly' ? t('fixed.yearlyHint') : undefined}
        error={errorText(form.errors.amount)}
        {...form.bind('amount')}
      />
      <div className={frequency === 'yearly' ? 'grid gap-4 sm:grid-cols-2' : 'grid'}>
        <SelectField
          label={t('fixed.dueDay')}
          hint={dueDay >= 29 ? t('fixed.dueDayShortMonth') : t(`fixed.dueDayHint.${frequency}`)}
          options={DUE_DAYS.map((d) => ({ value: String(d), label: t('fixed.dayOption', { day: d }) }))}
          {...form.bind('dueDay')}
        />
        {frequency === 'yearly' ? (
          <SelectField
            label={t('fixed.dueMonth')}
            options={MONTHS.map((m) => ({ value: String(m), label: monthName.format(new Date(Date.UTC(2000, m - 1, 1))) }))}
            {...form.bind('dueMonth')}
          />
        ) : null}
      </div>
    </EntryForm>
  )
}

export function FixedEditor(props: EditorProps) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const { data } = useData()
  const items = [...data.fixed_expenses].sort((a, b) => a.name.localeCompare(b.name, f.locale))

  return (
    <ListEditor
      {...props}
      items={items}
      listLabel={t('fixed.title')}
      addLabel={t('fixed.add')}
      empty={t('fixed.empty')}
      footer={items.length ? { label: t('fixed.total'), amount: f.money(monthlyFixed(items)) } : undefined}
      renderRow={(x) => ({
        title: x.name,
        meta: [
          x.frequency === 'yearly'
            ? t('fixed.meta.yearly', { amount: f.money(Math.ceil(x.amountCents / 12)) })
            : t('common:frequency.monthly'),
          x.frequency === 'yearly' && x.dueMonth
            ? t('fixed.dueYearly', { date: f.dayMonth(dueDateSample(x.dueDay, x.dueMonth)).replace(/ /g, '\u00a0') })
            : t('fixed.dueMonthly', { day: x.dueDay }),
        ].join(' · '),
        amount: f.money(x.amountCents),
      })}
      renderForm={(slot) => <FixedForm {...slot} />}
    />
  )
}
