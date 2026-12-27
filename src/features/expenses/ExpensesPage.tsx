import { ChevronLeft, ChevronRight, Repeat, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { sum } from '../../core/money'
import { addDays, periodFor } from '../../core/period'
import { useData } from '../../data/store'
import { useCategoryName } from '../../lib/categories'
import { useFormat } from '../../lib/format'
import { Button } from '../../ui/Button'
import { SelectField, TextField } from '../../ui/Field'
import { EmptyState, ErrorState, LoadingState, PageTitle } from '../../ui/primitives'
import { AddExpenseButton, useExpenseDialog } from './expenseDialogContext'
import { filterExpenses, groupByDate, shiftPeriod } from './expenseHelpers'
import { useCategoryOptions } from './useExpenseTools'

const LINK = 'inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent underline-offset-4 hover:underline'

export default function ExpensesPage() {
  const { t } = useTranslation('expenses')
  const { data, today, status, reload } = useData()
  const f = useFormat()
  const categoryName = useCategoryName()
  const categoryOptions = useCategoryOptions()
  const { openEdit } = useExpenseDialog()
  const payday = data.profile?.payday ?? 1

  const [offset, setOffset] = useState(0)
  const [categoryId, setCategoryId] = useState('')
  const [query, setQuery] = useState('')

  const currentPeriod = periodFor(today, payday)
  const period = shiftPeriod(currentPeriod, payday, offset)
  const latest = data.expenses.reduce((max, e) => (e.spentOn > max ? e.spentOn : max), today)
  const canGoNext = period.end < latest

  const inPeriod = useMemo(() => filterExpenses(data.expenses, { period, categoryId: '', query: '' }), [data.expenses, period])
  const filtered = useMemo(() => filterExpenses(inPeriod, { period, categoryId, query }), [inPeriod, period, categoryId, query])
  const groups = useMemo(() => groupByDate(filtered), [filtered])
  const isFiltered = Boolean(categoryId || query.trim())
  const clearFilters = () => {
    setQuery('')
    setCategoryId('')
  }
  const weekday = useMemo(() => new Intl.DateTimeFormat(f.locale, { weekday: 'long', timeZone: 'UTC' }), [f.locale])

  if (status === 'loading') return <LoadingState />
  if (status === 'error') return <ErrorState onRetry={() => void reload()} />

  const year = today.slice(0, 4)
  const sameYear = period.start.startsWith(year) || period.end.startsWith(year)
  const range = t('period.range', {
    from: sameYear ? f.dayMonth(period.start) : f.date(period.start),
    to: sameYear ? f.dayMonth(period.end) : f.date(period.end),
  })
  const dayLabel = (date: string) =>
    date === today ? t('list.today') : date === addDays(today, -1) ? t('list.yesterday') : weekday.format(new Date(`${date}T00:00:00Z`))

  return (
    <div>
      <PageTitle
        action={
          <div className="hidden lg:block">
            <AddExpenseButton />
          </div>
        }
      >
        {t('title')}
      </PageTitle>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pb-4">
        <div className="flex items-center gap-1">
          <Button variant="ghost" className="px-0 w-11" aria-label={t('period.previous')} onClick={() => setOffset((o) => o - 1)}>
            <ChevronLeft className="size-5" aria-hidden />
          </Button>
          <p className="min-w-32 text-center font-semibold num" aria-live="polite">
            {range}
          </p>
          <Button variant="ghost" className="px-0 w-11" aria-label={t('period.next')} disabled={!canGoNext} onClick={() => setOffset((o) => o + 1)}>
            <ChevronRight className="size-5" aria-hidden />
          </Button>
          {offset !== 0 ? (
            <Button variant="link" className="ml-2" onClick={() => setOffset(0)}>
              {t('period.backToCurrent')}
            </Button>
          ) : null}
        </div>
        <div className="flex gap-6">
          <Link to="/expenses/recurring" className={LINK}>
            <Repeat className="size-4" aria-hidden />
            {t('links.recurring')}
          </Link>
          <Link to="/expenses/import" className={LINK}>
            <Upload className="size-4" aria-hidden />
            {t('links.import')}
          </Link>
        </div>
      </div>

      <dl className="flex items-baseline justify-between gap-4 border-t border-line py-4">
        <div>
          <dt className="text-sm text-muted">{t('period.spent')}</dt>
          <dd className="text-sm text-muted">{t('period.count', { count: inPeriod.length })}</dd>
        </div>
        <dd className="text-right text-lg font-semibold num">{f.money(sum(inPeriod.map((e) => e.amountCents)))}</dd>
      </dl>

      <div role="search" className="grid gap-4 border-t border-line py-4 sm:grid-cols-2" aria-label={t('filters.label')}>
        <TextField
          label={t('filters.search')}
          type="search"
          name="q"
          placeholder={t('filters.searchPlaceholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <SelectField
          label={t('filters.category')}
          name="category"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          options={[{ value: '', label: t('filters.allCategories') }, ...categoryOptions]}
        />
      </div>

      {isFiltered && filtered.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line text-sm">
          <p className="py-2 num">{t('period.filtered', { amount: f.money(sum(filtered.map((e) => e.amountCents))), count: filtered.length })}</p>
          <Button variant="link" onClick={clearFilters}>
            {t('filters.clear')}
          </Button>
        </div>
      ) : null}

      {inPeriod.length === 0 ? (
        <div className="border-t border-line">
          <EmptyState title={t('empty.title')}>{t('empty.hint')}</EmptyState>
        </div>
      ) : filtered.length === 0 ? (
        <div className="border-t border-line">
          <EmptyState
            title={t('filteredEmpty.title')}
            action={
              <Button onClick={clearFilters}>{t('filters.clear')}</Button>
            }
          >
            {t('filteredEmpty.hint')}
          </EmptyState>
        </div>
      ) : (
        <ul aria-label={t('list.label')}>
          {groups.map((g) => (
            <li key={g.date}>
              <h2 className="flex items-baseline justify-between gap-4 border-y border-line bg-bg pt-4 pb-1 text-sm text-muted">
                <span>
                  <span className="font-medium text-text first-letter:uppercase inline-block">{dayLabel(g.date)}</span> {f.dayMonth(g.date)}
                </span>
                <span className="num">{f.money(g.totalCents)}</span>
              </h2>
              <ul className="divide-y divide-line">
                {g.items.map((e) => {
                  const category = categoryName(e.categoryId)
                  return (
                    <li key={e.id}>
                      <button
                        type="button"
                        onClick={() => openEdit(e)}
                        className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-3 text-left hover:bg-accent-soft"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium lg:whitespace-normal" title={e.description}>
                            {e.description || category}
                          </span>
                          <span className="block text-sm text-muted">
                            {category}
                            {e.source === 'recurring' ? ` · ${t('list.fromRecurring')}` : e.source === 'import' ? ` · ${t('list.fromImport')}` : ''}
                          </span>
                        </span>
                        <span className="text-right font-medium num">{f.money(e.amountCents)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
