import { useTranslation } from 'react-i18next'
import { monthlyIncome } from '../../core/budget'
import { useData } from '../../data/store'
import type { IncomeRow } from '../../data/types'
import { useFormat } from '../../lib/format'
import { newId } from '../../lib/id'
import { MoneyField, SelectField, TextField } from '../../ui/Field'
import { incomeFields, incomeType, INCOME_TYPES, validateAmount, validateName, type IncomeType } from './forms'
import { useErrorText, useFormState, useReportDirty } from './hooks'
import { EntryForm, ListEditor, type EditorProps, type FormSlot } from './ListEditor'

function IncomeForm({ item, close, onDirty }: FormSlot<IncomeRow>) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const errorText = useErrorText()
  const { save, remove } = useData()
  const form = useFormState({
    name: item?.name ?? '',
    amount: item ? f.amountInput(item.amountCents) : '',
    type: item ? incomeType(item) : ('regular' as IncomeType),
  })
  useReportDirty(onDirty, form.dirty)
  const type = form.values.type

  const submit = () => {
    const name = validateName(form.values.name)
    const amount = validateAmount(form.values.amount)
    if (!name.ok || !amount.ok) {
      form.setErrors({ name: name.ok ? undefined : name.error, amount: amount.ok ? undefined : amount.error })
      return
    }
    void form.run(async () => {
      await save('income_sources', { id: item?.id ?? newId(), name: name.value, amountCents: amount.value, ...incomeFields(type) })
      close()
    })
  }

  return (
    <EntryForm
      title={item ? t('income.editTitle') : t('income.add')}
      submitLabel={item ? t('common:actions.save') : t('income.add')}
      busy={form.busy}
      failed={form.failed}
      onSubmit={submit}
      onCancel={close}
      onDelete={
        item
          ? () =>
              void form.run(async () => {
                await remove('income_sources', item.id)
                close()
              })
          : undefined
      }
    >
      <TextField label={t('income.name')} placeholder={t('income.namePlaceholder')} error={errorText(form.errors.name)} {...form.bind('name')} />
      <SelectField
        label={t('income.type')}
        options={INCOME_TYPES.map((value) => ({ value, label: t(`income.types.${value}`) }))}
        {...form.bind('type')}
      />
      <MoneyField
        label={t(`income.amount.${type}`)}
        hint={t(`income.hint.${type}`)}
        error={errorText(form.errors.amount)}
        {...form.bind('amount')}
      />
    </EntryForm>
  )
}

export function IncomeEditor(props: EditorProps) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const { data } = useData()
  const items = [...data.income_sources].sort((a, b) => a.name.localeCompare(b.name, f.locale))

  return (
    <ListEditor
      {...props}
      items={items}
      listLabel={t('income.title')}
      addLabel={t('income.add')}
      empty={t('income.empty')}
      footer={items.length ? { label: t('income.total'), amount: f.money(monthlyIncome(items)) } : undefined}
      renderRow={(i) => {
        const type = incomeType(i)
        return {
          title: i.name,
          meta: type === 'yearly' ? t('income.meta.yearly', { amount: f.money(Math.floor(i.amountCents / 12)) }) : t(`income.meta.${type}`),
          amount: f.money(i.amountCents),
        }
      }}
      renderForm={(slot) => <IncomeForm {...slot} />}
    />
  )
}
