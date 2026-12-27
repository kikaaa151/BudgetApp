import { Fragment, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { addDays, type IsoDate } from '../../core/period'
import type { CategoryPace } from '../../core/pacing'
import { useDashboard } from '../../data/store'
import { useCategoryName } from '../../lib/categories'
import { useFormat, type Formatters } from '../../lib/format'
import { AddExpenseButton, useExpenseDialog } from '../expenses/expenseDialogContext'
import { EmptyState, ProgressBar, Section, StatusNote } from '../../ui/primitives'
import { DuePayments } from './DuePayments'

const MOBILE_EXTRA = 3
const RECENT_MOBILE = 3

function monthYear(date: IsoDate): string {
  const [year, month] = date.split('-')
  return `${Number(month)}/${year}`
}

function useListFormat(locale: string) {
  return useMemo(() => new Intl.ListFormat(locale, { type: 'conjunction' }), [locale])
}

function CategoryNote({ c, f, names }: { c: CategoryPace & { from: string[]; to: string[] }; f: Formatters; names: Intl.ListFormat }) {
  const { t } = useTranslation('dashboard')
  const gave = c.to.length
    ? t('categories.gave', {
        original: f.money(c.limitCents),
        amount: f.money(c.limitCents - c.adjustedLimitCents),
        to: names.format(c.to),
      })
    : null
  if (c.alert === 'exceeded') return <StatusNote tone="danger" className="mt-1">{t('categories.exceeded', { amount: f.money(c.overspentCents) })}</StatusNote>
  if (c.originalOverspentCents > 0)
    return (
      <StatusNote tone="move" className="mt-1">
        {t('categories.covered', { amount: f.money(c.adjustedLimitCents - c.limitCents), from: names.format(c.from) })}
      </StatusNote>
    )
  if (c.alert === 'exhausted')
    return <StatusNote tone="warning" className="mt-1">{[t('categories.exhausted'), gave].filter(Boolean).join(' ')}</StatusNote>
  if (c.alert === 'warning')
    return <StatusNote tone="warning" className="mt-1">{[t('categories.warning', { pct: f.pct(c.usedPct) }), gave].filter(Boolean).join(' ')}</StatusNote>
  if (gave) return <StatusNote tone="move" className="mt-1">{gave}</StatusNote>
  return null
}

export default function DashboardPage() {
  const { t } = useTranslation('dashboard')
  const d = useDashboard()
  const f = useFormat()
  const names = useListFormat(f.locale)
  const categoryName = useCategoryName()
  const { openEdit } = useExpenseDialog()
  const [showAll, setShowAll] = useState(false)

  const categories = d.categoriesByUsage.map((c) => ({
    ...c,
    from: d.pace.transfers.filter((tr) => tr.toCategoryId === c.categoryId).map((tr) => categoryName(tr.fromCategoryId)),
    to: d.pace.transfers.filter((tr) => tr.fromCategoryId === c.categoryId).map((tr) => categoryName(tr.toCategoryId)),
  }))
  const important = categories.filter((c) => c.alert !== 'none' || c.originalOverspentCents > 0)
  const visible = new Set([...important, ...categories.filter((c) => !important.includes(c)).slice(0, MOBILE_EXTRA)].map((c) => c.categoryId))
  const hiddenCount = categories.length - visible.size

  const nextPayday = addDays(d.period.end, 1)
  const cash = d.cash?.forecast ?? null
  const b = d.budget
  const complete = d.trend.slice(0, -1).filter((p) => p.spentCents > 0)
  const current = d.trend.at(-1)
  const trendMax = Math.max(...d.trend.map((p) => p.spentCents), d.trendAverageCents, 1) * 1.1
  const goals = [...d.savings.allocations].sort((a, z) => z.cents - a.cents)
  const w = b.windfall
  const extraRows = (
    [
      [t('savings.extraFixed'), w.coveredFixedCents],
      [t('savings.extraSavings'), w.savingsCents],
      [t('savings.extraSpending'), w.spendingCents],
    ] as const
  ).filter(([, cents]) => cents > 0)

  return (
    <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[auto_auto_auto_auto_auto_1fr] lg:gap-x-16">
      <div className="order-1 flex items-end justify-between gap-4 pt-2 pb-6 lg:col-span-2 lg:row-start-1">
        <div>
          <h1 className="text-sm font-medium text-muted">{t('todayTitle')}</h1>
          <p className="my-1 text-xl font-semibold num">{f.money(d.todayCents)}</p>
          <p className="text-sm text-muted">
            {t('meta', { count: d.pace.daysLeft, date: f.dayMonth(nextPayday) })}
          </p>
          {cash && cash.shortfallCents > 0 ? (
            <StatusNote tone="danger" className="mt-2">
              {cash.unpaidFixedCents > 0
                ? t('cash.shortfall', {
                    balance: f.signedMoney(cash.balanceCents),
                    unpaid: f.money(cash.unpaidFixedCents),
                    shortfall: f.money(cash.shortfallCents),
                  })
                : t('cash.shortfallPaid', { balance: f.signedMoney(cash.balanceCents), shortfall: f.money(cash.shortfallCents) })}
            </StatusNote>
          ) : cash && cash.dailyCents < d.pace.dailyCents ? (
            <StatusNote tone="info" className="mt-2">
              {t('cash.limited', { balance: f.signedMoney(cash.balanceCents) })}
            </StatusNote>
          ) : null}
          {!cash ? (
            <Link to="/settings/budget" className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-accent">
              {t('cash.enterBalance')}
            </Link>
          ) : null}
          {d.pace.uncoveredOverspendCents > 0 ? (
            <StatusNote tone="danger" className="mt-2">
              {t('uncovered', { amount: f.money(d.pace.uncoveredOverspendCents) })}
            </StatusNote>
          ) : null}
          {b.status !== 'ok' ? (
            <div className="mt-2">
              <StatusNote tone={b.status === 'reduced_savings' ? 'warning' : 'danger'}>
                {t(`status.${b.status}`, {
                  amount: f.money(b.shortfallCents),
                  requested: f.pct(b.requestedSavingsPct),
                  max: f.pct(b.maxSavingsPct),
                })}{' '}
                <Link to="/settings/budget" className="font-medium underline underline-offset-4">
                  {t('status.fix')}
                </Link>
              </StatusNote>
            </div>
          ) : null}
        </div>
        <div className="hidden lg:block">
          <AddExpenseButton />
        </div>
      </div>

      <Section
        title={t('categories.title')}
        className="order-2 lg:col-start-1 lg:row-span-5 lg:row-start-2"
        action={
          <Link to="/settings/budget" className="inline-flex min-h-11 items-center text-sm font-medium text-accent">
            {t('categories.edit')}
          </Link>
        }
      >
        {categories.length === 0 ? (
          <EmptyState title={t('categories.empty')} />
        ) : (
          <ul className="divide-y divide-line" id="dashboard-categories">
            {categories.map((c) => {
              const name = categoryName(c.categoryId)
              const tone =
                c.alert === 'exceeded' ? 'danger' : c.originalOverspentCents > 0 || c.alert === 'none' ? undefined : 'warning'
              return (
                <li key={c.categoryId} className={`py-3 ${!showAll && !visible.has(c.categoryId) ? 'hidden lg:block' : ''}`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">{name}</span>
                    <span className="text-sm num">
                      <span className="font-medium">{f.money(c.spentCents)}</span>{' '}
                      <span className="text-muted">{t('categories.of', { limit: f.money(c.adjustedLimitCents) })}</span>
                    </span>
                  </div>
                  <ProgressBar value={c.usedPct} tone={tone} label={t('categories.progress', { name, pct: f.pct(c.usedPct) })} />
                  <CategoryNote c={c} f={f} names={names} />
                </li>
              )
            })}
          </ul>
        )}
        {hiddenCount > 0 ? (
          <button
            type="button"
            className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-accent lg:hidden"
            aria-expanded={showAll}
            aria-controls="dashboard-categories"
            onClick={() => setShowAll((v) => !v)}
          >
            {showAll ? t('common:actions.showLess') : t('common:actions.showMore', { count: hiddenCount })}
          </button>
        ) : null}
      </Section>

      <DuePayments d={d} className="order-3 lg:col-start-2 lg:row-start-2" />

      <Section
        title={t('recent.title')}
        className="order-4 lg:col-start-2 lg:row-start-5"
        action={
          <Link to="/expenses" className="inline-flex min-h-11 items-center text-sm font-medium text-accent">
            {t('recent.all')}
          </Link>
        }
      >
        {d.recent.length === 0 ? (
          <EmptyState title={t('recent.empty')}>{t('recent.emptyHint')}</EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {d.recent.map((e, i) => (
              <li key={e.id} className={i >= RECENT_MOBILE ? 'hidden lg:block' : ''}>
                <button
                  type="button"
                  onClick={() => openEdit(e)}
                  className="grid w-full grid-cols-[48px_minmax(0,1fr)_auto] gap-x-3 py-3 text-left hover:bg-accent-soft"
                >
                  <span className="text-sm text-muted num">{f.dayMonth(e.spentOn)}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium lg:whitespace-normal" title={e.description}>
                      {e.description || categoryName(e.categoryId)}
                    </span>
                    <span className="text-xs text-muted">{categoryName(e.categoryId)}</span>
                  </span>
                  <span className="text-right text-sm font-medium num">{f.money(e.amountCents)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={t('savings.title')} className="order-5 lg:col-start-2 lg:row-start-3">
        <dl className="grid grid-cols-[1fr_auto] gap-y-1 border-b border-line pb-3 text-sm">
          <dt>{t('savings.income')}</dt>
          <dd className="pl-3 text-right num">{f.money(b.incomeCents)}</dd>
          {w.surplusCents > 0 ? (
            <>
              <dt>{t('savings.extra')}</dt>
              <dd className="pl-3 text-right num">+{f.money(w.surplusCents)}</dd>
              {extraRows.map(([label, cents]) => (
                <Fragment key={label}>
                  <dt className="pl-4 text-muted">{label}</dt>
                  <dd className="pl-3 text-right text-muted num">{f.money(cents)}</dd>
                </Fragment>
              ))}
            </>
          ) : null}
          <dt>{t('savings.fixed')}</dt>
          <dd className="pl-3 text-right num">{f.signedMoney(-b.fixedCents)}</dd>
          <dt>
            {w.savingsCents > 0 ? t('savings.savingsWithExtra', { pct: f.pct(b.savingsPct) }) : t('savings.savings', { pct: f.pct(b.savingsPct) })}
          </dt>
          <dd className="pl-3 text-right num">{f.signedMoney(-b.savingsCents)}</dd>
          <dt className="border-t border-line-strong pt-1 font-semibold">{t('savings.spendable')}</dt>
          <dd className="border-t border-line-strong pt-1 pl-3 text-right font-semibold num">{f.money(b.spendableCents)}</dd>
        </dl>
        {goals.length === 0 ? (
          <EmptyState
            title={t('savings.noGoals')}
            action={
              <Link to="/settings/budget" className="inline-flex min-h-11 items-center text-sm font-medium text-accent">
                {t('savings.addGoal')}
              </Link>
            }
          />
        ) : (
          <>
            <p className="mt-4 text-sm font-semibold">{t('savings.splitTitle', { amount: f.money(b.savingsCents) })}</p>
            <ul className="divide-y divide-line">
              {goals.map((a) => {
                const g = d.goals.find((x) => x.id === a.goalId)
                if (!g) return null
                const progress = g.targetCents ? (g.savedCents * 100) / g.targetCents : 100
                const values = { saved: f.money(g.savedCents), target: f.money(g.targetCents) }
                const note =
                  g.kind === 'reserve'
                    ? [t('savings.reserveNote', values), g.reserveMonths ? t('savings.reserveMonths', { count: g.reserveMonths }) : null]
                        .filter(Boolean)
                        .join(' ')
                    : g.targetDate
                      ? t('savings.goalNote', { ...values, date: f.date(g.targetDate) })
                      : t('savings.goalNoDate', values)
                return (
                  <li key={g.id} className="py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span>{g.name}</span>
                      <span className="font-medium num">{f.money(a.cents)}</span>
                    </div>
                    <ProgressBar value={progress} label={t('savings.progress', { name: g.name, pct: f.pct(Math.round(progress)) })} />
                    <p className="mt-1 text-sm text-muted">{note}</p>
                    {a.status === 'done' ? (
                      <StatusNote tone="ok" className="mt-1">
                        {t('savings.done')}
                      </StatusNote>
                    ) : a.status === 'on_track' ? (
                      <StatusNote tone="ok" className="mt-1">
                        {t('savings.onTrack', { amount: f.money(a.requiredCents) })}
                      </StatusNote>
                    ) : a.status === 'behind' && g.targetDate ? (
                      <StatusNote tone="warning" className="mt-1">
                        {t('savings.behind', { date: f.date(g.targetDate), amount: f.money(a.shortfallCents) })}{' '}
                        {a.projectedDate ? t('savings.projected', { date: monthYear(a.projectedDate) }) : t('savings.nothingLeft')}
                      </StatusNote>
                    ) : null}
                    {g.kind === 'reserve' && a.status !== 'done' && g.savedCents < d.savings.miniReserveCents ? (
                      <StatusNote tone="info" className="mt-1">
                        {t('savings.miniFirst', { amount: f.money(d.savings.miniReserveCents) })}
                      </StatusNote>
                    ) : null}
                  </li>
                )
              })}
              {d.savings.unassignedCents > 0 ? (
                <li className="flex justify-between py-3">
                  <span>{t('savings.unassigned')}</span>
                  <span className="font-medium num">{f.money(d.savings.unassignedCents)}</span>
                </li>
              ) : null}
            </ul>
          </>
        )}
      </Section>

      <Section title={t('trend.title')} className="order-6 lg:col-start-2 lg:row-start-4">
        {current ? (
          <>
            <p className="text-sm text-muted">
              {complete.length
                ? t('trend.summary', {
                    spent: f.money(current.spentCents),
                    from: f.monthShort(complete[0]!.period.start),
                    to: f.monthShort(complete.at(-1)!.period.start),
                    average: f.money(d.trendAverageCents),
                  })
                : t('trend.noHistory', { spent: f.money(current.spentCents) })}
            </p>
            <div
              role="img"
              aria-label={t('trend.chartLabel', { average: f.money(d.trendAverageCents), spent: f.money(current.spentCents) })}
              className="relative mt-7 mb-1 grid h-36 grid-cols-6 items-end gap-2"
            >
              {d.trend.map((p, i) => {
                const isCurrent = i === d.trend.length - 1
                return (
                  <div
                    key={p.period.start}
                    className={`rounded-t-[2px] ${isCurrent ? 'border-[1.5px] border-b-0 border-accent bg-[repeating-linear-gradient(135deg,var(--c-accent)_0_3px,transparent_3px_7px)]' : 'bg-line-strong'}`}
                    style={{ height: `${(p.spentCents / trendMax) * 100}%` }}
                  />
                )
              })}
              {complete.length ? (
                <div className="absolute inset-x-0 border-t-[1.5px] border-dashed border-text" style={{ bottom: `${(d.trendAverageCents / trendMax) * 100}%` }}>
                  <span className="absolute right-0 bottom-1 bg-bg pl-1 text-xs">{t('trend.average', { amount: f.money(d.trendAverageCents) })}</span>
                </div>
              ) : null}
            </div>
            <div className="grid grid-cols-6 gap-2 text-center text-xs text-muted" aria-hidden>
              {d.trend.map((p, i) => (
                <span key={p.period.start}>
                  {f.monthShort(p.period.start)}
                  {i === d.trend.length - 1 ? '*' : ''}
                </span>
              ))}
            </div>
            <div className="mt-3 grid gap-1 text-xs text-muted">
              {complete.length ? (
                <span className="flex items-center gap-2">
                  <i className="inline-block h-0 w-4 border-t-[1.5px] border-dashed border-text" aria-hidden />
                  {t('trend.legendAverage', { from: f.monthShort(complete[0]!.period.start), to: f.monthShort(complete.at(-1)!.period.start) })}
                </span>
              ) : null}
              <span className="flex items-center gap-2">
                <i className="inline-block h-2.5 w-4 border-[1.5px] border-accent bg-[repeating-linear-gradient(135deg,var(--c-accent)_0_3px,transparent_3px_7px)]" aria-hidden />
                {t('trend.legendCurrent', { month: f.monthShort(current.period.start), date: f.dayMonth(d.period.end) })}
              </span>
            </div>
          </>
        ) : null}
      </Section>
    </div>
  )
}
