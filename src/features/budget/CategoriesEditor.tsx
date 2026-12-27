import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { computeBudget } from '../../core/budget'
import { DEFAULT_CATEGORY_KEYS, type Priority } from '../../core/types'
import { budgetInput } from '../../data/selectors'
import { useData } from '../../data/store'
import type { CategoryRow } from '../../data/types'
import { categoryLabel } from '../../lib/categories'
import { useFormat } from '../../lib/format'
import { newId } from '../../lib/id'
import { ChoiceGroup, MoneyField, TextField } from '../../ui/Field'
import { StatusNote } from '../../ui/primitives'
import { categoryUsage, CUSTOM_BASE_SHARE, validateAmount, validateName } from './forms'
import { useErrorText, useFormState, useReportDirty } from './hooks'
import { EntryForm, ListEditor, type EditorProps, type FormSlot } from './ListEditor'

const PRIORITIES: readonly Priority[] = ['low', 'medium', 'high']

function CategoryForm({ item, close, onDirty }: FormSlot<CategoryRow>) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const errorText = useErrorText()
  const groupName = useId()
  const { data, save, remove } = useData()
  const form = useFormState({
    name: item?.name ?? '',
    priority: item?.priority ?? ('medium' as Priority),
    min: item?.minCents ? f.amountInput(item.minCents) : '',
  })
  useReportDirty(onDirty, form.dirty)
  const isDefault = Boolean(item?.key)
  const usage = item ? categoryUsage(item, data.expenses, data.recurring_payments) : null

  const submit = () => {
    const name = isDefault ? ({ ok: true, value: item!.name } as const) : validateName(form.values.name)
    const min = validateAmount(form.values.min, { allowZero: true })
    if (!name.ok || !min.ok) {
      form.setErrors({ name: name.ok ? undefined : name.error, min: min.ok ? undefined : min.error })
      return
    }
    void form.run(async () => {
      await save('categories', {
        id: item?.id ?? newId(),
        ...(item?.key ? { key: item.key } : {}),
        name: name.value,
        priority: form.values.priority,
        minCents: min.value,
        baseShare: item?.baseShare ?? CUSTOM_BASE_SHARE,
      })
      close()
    })
  }

  const inUse = usage && !isDefault && !usage.canDelete
  const uses = usage
    ? [
        usage.expenses ? t('categories.expenseCount', { count: usage.expenses }) : null,
        usage.recurring ? t('categories.recurringCount', { count: usage.recurring }) : null,
      ].filter(Boolean)
    : []

  return (
    <EntryForm
      title={item ? categoryLabel(item, (k) => t(`common:${k}`)) : t('categories.add')}
      submitLabel={item ? t('common:actions.save') : t('categories.add')}
      busy={form.busy}
      failed={form.failed}
      onSubmit={submit}
      onCancel={close}
      onDelete={
        item && !isDefault
          ? () =>
              void form.run(async () => {
                await remove('categories', item.id)
                close()
              })
          : undefined
      }
      deleteDisabled={Boolean(inUse)}
    >
      {isDefault ? null : (
        <TextField
          label={t('categories.name')}
          placeholder={t('categories.namePlaceholder')}
          error={errorText(form.errors.name)}
          {...form.bind('name')}
        />
      )}
      <ChoiceGroup
        legend={t('categories.priority')}
        name={groupName}
        value={form.values.priority}
        columns={3}
        options={PRIORITIES.map((value) => ({ value, label: t(`common:priority.${value}`) }))}
        onChange={(value) => form.setField('priority', value)}
      />
      <MoneyField label={t('categories.min')} hint={t('categories.minHint')} error={errorText(form.errors.min)} {...form.bind('min')} />
      {inUse ? <StatusNote tone="info">{t('categories.inUse', { uses: uses.join(t('categories.and')) })}</StatusNote> : null}
    </EntryForm>
  )
}

function order(c: CategoryRow): number {
  return c.key ? DEFAULT_CATEGORY_KEYS.indexOf(c.key) : DEFAULT_CATEGORY_KEYS.length
}

export function CategoriesEditor(props: EditorProps) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const { data } = useData()
  const label = (c: CategoryRow) => categoryLabel(c, (k) => t(`common:${k}`))
  const items = [...data.categories].sort((a, b) => order(a) - order(b) || label(a).localeCompare(label(b), f.locale))
  const limits = useMemo(() => {
    try {
      return new Map(computeBudget(budgetInput(data)).allocations.map((a) => [a.categoryId, a.limitCents]))
    } catch {
      return new Map<string, number>()
    }
  }, [data])

  return (
    <ListEditor
      {...props}
      items={items}
      listLabel={t('categories.title')}
      addLabel={t('categories.add')}
      empty={t('categories.empty')}
      header={{ name: t('categories.headerName'), amount: t('categories.headerLimit') }}
      renderRow={(c) => ({
        title: label(c),
        meta: [
          t('categories.priorityMeta', { priority: t(`common:priority.${c.priority}`) }),
          c.minCents ? t('categories.minMeta', { amount: f.money(c.minCents) }) : null,
        ]
          .filter(Boolean)
          .join(' · '),
        amount: f.money(limits.get(c.id) ?? 0),
      })}
      renderForm={(slot) => <CategoryForm {...slot} />}
    />
  )
}
