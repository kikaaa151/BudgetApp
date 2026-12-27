import { ChevronLeft, ChevronRight, Repeat, Search, Upload } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { sum } from '../../core/money'
import { addDays, periodFor } from '../../core/period'
import { useData } from '../../data/store'
import { useCategoryName } from '../../lib/categories'
import { useFormat } from '../../lib/format'
import { Button } from '../../ui/Button'
import { Panel } from '../../ui/layout'
import { EmptyState, ErrorState, LoadingState, PageTitle } from '../../ui/primitives'
import { AddExpenseButton, useExpenseDialog } from './expenseDialogContext'
import { filterExpenses, groupByDate, shiftPeriod } from './expenseHelpers'
import { useCategoryOptions } from './useExpenseTools'

const LINK = 'inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent underline-offset-4 hover:underline'
const CONTROL = 'min-h-11 w-full rounded-sm border border-line-strong bg-surface py-2 text-base text-text placeholder:text-muted'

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
  const weekdayShort = useMemo(() => new Intl.DateTimeFormat(f.locale, { weekday: 'short', timeZone: 'UTC' }), [f.locale])
  const searchId = useId()
  const categorySelectId = useId()

  if (status === 'loading') return <LoadingState />
  if (status === 'error') return <ErrorState onRetry={() => void reload()} />

  const year = today.slice(0, 4)
  const sameYear = period.start.startsWith(year) || period.end.startsWith(year)
  const range = t('period.range', {
    from: sameYear ? f.dayMonth(period.start) : f.date(period.start),
    to: sameYear ? f.dayMonth(period.end) : f.date(period.end),
  })
  const relative = (date: string) => (date === today ? t('list.today') : date === addDays(today, -1) ? t('list.yesterday') : null)
  const utc = (date: string) => new Date(`${date}T00:00:00Z`)

  return (
    <div>
      <PageTitle
        action={
          <div className="flex flex-wrap items-center gap-x-6">
            <Link to="/expenses/recurring" className={LINK}>
              <Repeat className="size-4" aria-hidden />
              {t('links.recurring')}
            </Link>
            <Link to="/expenses/import" className={LINK}>
              <Upload className="size-4" aria-hidden />
              {t('links.import')}
            </Link>
            <div className="hidden lg:block">
              <AddExpenseButton />
            </div>
          </div>
        }
      >
        {t('title')}
      </PageTitle>

      <Panel className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2 pr-4 pl-1 lg:pl-3">
          <div className="flex flex-wrap items-center gap-x-1">
            <Button variant="ghost" className="w-11 px-0" aria-label={t('period.previous')} onClick={() => setOffset((o) => o - 1)}>
              <ChevronLeft className="size-5" aria-hidden />
            </Button>
            <p className="min-w-28 text-center font-semibold num" aria-live="polite">
              {range}
            </p>
            <Button variant="ghost" className="w-11 px-0" aria-label={t('period.next')} disabled={!canGoNext} onClick={() => setOffset((o) => o + 1)}>
              <ChevronRight className="size-5" aria-hidden />
            </Button>
            {offset !== 0 ? (
              <Button variant="link" className="ml-2" onClick={() => setOffset(0)}>
                {t('period.backToCurrent')}
              </Button>
            ) : null}
          </div>
          <dl className="ml-auto text-right">
            <dt className="sr-only">{t('period.spent')}</dt>
            <dd className="text-lg font-semibold num">{f.money(sum(inPeriod.map((e) => e.amountCents)))}</dd>
            <dd className="text-sm text-muted">{t('period.count', { count: inPeriod.length })}</dd>
          </dl>
        </div>

        <div role="search" aria-label={t('filters.label')} className="grid gap-3 border-t border-line p-4 sm:grid-cols-[minmax(0,1fr)_240px]">
          <div className="relative">
            <label htmlFor={searchId} className="sr-only">
              {t('filters.search')}
            </label>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" aria-hidden />
            <input
              id={searchId}
              type="search"
              name="q"
              autoComplete="off"
              placeholder={t('filters.searchPlaceholder')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className={`${CONTROL} pr-3 pl-10`}
            />
          </div>
          <div>
            <label htmlFor={categorySelectId} className="sr-only">
              {t('filters.category')}
            </label>
            <select id={categorySelectId} name="category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={`${CONTROL} px-3`}>
              {[{ value: '', label: t('filters.allCategories') }, ...categoryOptions].map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {isFiltered && filtered.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line px-4 text-sm">
            <p className="py-2 num">{t('period.filtered', { amount: f.money(sum(filtered.map((e) => e.amountCents))), count: filtered.length })}</p>
            <Button variant="link" onClick={clearFilters}>
              {t('filters.clear')}
            </Button>
          </div>
        ) : null}
      </Panel>

      {inPeriod.length === 0 ? (
        <EmptyState title={t('empty.title')}>{t('empty.hint')}</EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState title={t('filteredEmpty.title')} action={<Button onClick={clearFilters}>{t('filters.clear')}</Button>}>
          {t('filteredEmpty.hint')}
        </EmptyState>
      ) : (
        <ul aria-label={t('list.label')} className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
          {groups.map((g) => {
            const rel = relative(g.date)
            return (
              <li key={g.date} className="grid grid-cols-[72px_minmax(0,1fr)] lg:grid-cols-[144px_minmax(0,1fr)]">
                <h2 className="pt-3 pl-4">
                  <span className="block text-sm font-medium num">{f.dayMonth(g.date)}</span>
                  <span className="block text-xs text-muted first-letter:uppercase">
                    {rel ?? (
                      <>
                        <span className="lg:hidden">{weekdayShort.format(utc(g.date))}</span>
                        <span className="hidden lg:inline">{weekday.format(utc(g.date))}</span>
                      </>
                    )}
                  </span>
                </h2>
                <div className="min-w-0">
                  <ul>
                    {g.items.map((e) => {
                      const category = categoryName(e.categoryId)
                      const source = e.source === 'recurring' ? t('list.fromRecurring') : e.source === 'import' ? t('list.fromImport') : null
                      const meta = source ? `${category} · ${source}` : category
                      return (
                        <li key={e.id}>
                          <button
                            type="button"
                            onClick={() => openEdit(e)}
                            className="grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-2 pr-4 pl-2 text-left hover:bg-accent-soft focus-visible:-outline-offset-2 lg:min-h-12 lg:grid-cols-[minmax(0,1fr)_200px_96px]"
                          >
                            <span className="min-w-0">
                              <span className="block truncate font-medium" title={e.description}>
                                {e.description || category}
                              </span>
                              <span className="block truncate text-sm text-muted lg:hidden">{meta}</span>
                            </span>
                            <span className="hidden truncate text-sm text-muted lg:block" title={meta}>
                              {meta}
                            </span>
                            <span className="text-right font-medium num">{f.money(e.amountCents)}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                  {g.items.length > 1 ? (
                    <p className="pr-4 pb-3 text-right text-sm text-muted num">{t('list.dayTotal', { amount: f.money(g.totalCents) })}</p>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
