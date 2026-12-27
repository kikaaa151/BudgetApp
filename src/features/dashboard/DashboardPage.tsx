import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { addDays } from '../../core/period'
import type { PeriodBudget } from '../../core/windfall'
import { useDashboard } from '../../data/store'
import { useCategoryName } from '../../lib/categories'
import { useFormat } from '../../lib/format'
import { Panel } from '../../ui/layout'
import { EmptyState, StatusNote } from '../../ui/primitives'
import { AddExpenseButton, useExpenseDialog } from '../expenses/expenseDialogContext'
import { CategoriesSection } from './CategoriesSection'
import { ActionLink, DashSection } from './DashSection'
import { DuePayments } from './DuePayments'
import { SavingsSection } from './SavingsSection'
import { TrendSection } from './TrendSection'

const RECENT_MOBILE = 3

const FIX_ROUTE: Record<Exclude<PeriodBudget['status'], 'ok'>, string> = {
  deficit: '/settings/fixed',
  below_minimums: '/settings/categories',
  reduced_savings: '/settings/savings',
}

export default function DashboardPage() {
  const { t } = useTranslation('dashboard')
  const d = useDashboard()
  const f = useFormat()
  const categoryName = useCategoryName()
  const { openEdit } = useExpenseDialog()

  const nextPayday = addDays(d.period.end, 1)
  const cash = d.cash?.forecast ?? null
  const b = d.budget

  const alerts = [
    cash && cash.shortfallCents > 0 ? (
      <StatusNote key="cash" tone="danger">
        {cash.unpaidFixedCents > 0
          ? t('cash.shortfall', {
              balance: f.signedMoney(cash.balanceCents),
              unpaid: f.money(cash.unpaidFixedCents),
              shortfall: f.money(cash.shortfallCents),
            })
          : t('cash.shortfallPaid', { balance: f.signedMoney(cash.balanceCents), shortfall: f.money(cash.shortfallCents) })}
      </StatusNote>
    ) : cash && cash.dailyCents < d.pace.dailyCents ? (
      <StatusNote key="cash" tone="info">
        {t('cash.limited', { balance: f.signedMoney(cash.balanceCents) })}
      </StatusNote>
    ) : null,
    d.pace.uncoveredOverspendCents > 0 ? (
      <StatusNote key="uncovered" tone="danger">
        {t('uncovered', { amount: f.money(d.pace.uncoveredOverspendCents) })}
      </StatusNote>
    ) : null,
    b.status !== 'ok' ? (
      <StatusNote key="status" tone={b.status === 'reduced_savings' ? 'warning' : 'danger'}>
        {t(`status.${b.status}`, {
          amount: f.money(b.shortfallCents),
          requested: f.pct(b.requestedSavingsPct),
          max: f.pct(b.maxSavingsPct),
        })}{' '}
        <Link to={FIX_ROUTE[b.status]} className="font-medium underline underline-offset-4">
          {t('status.fix')}
        </Link>
      </StatusNote>
    ) : null,
  ].filter(Boolean)

  return (
    <div className="flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-8">
      <Panel as="section" className="order-1 p-4 lg:order-none lg:col-span-2 lg:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-sm font-medium text-muted">{t('todayTitle')}</h1>
            <p className="mt-1 text-xl font-semibold num">{f.money(d.todayCents)}</p>
            <p className="mt-1 text-sm text-muted num">{t('meta', { count: d.pace.daysLeft, date: f.dayMonth(nextPayday) })}</p>
            <p className="text-sm num">
              {t('left', { remaining: f.money(d.pace.totalRemainingCents), total: f.money(d.pace.totalLimitCents) })}
            </p>
          </div>
          <div className="hidden lg:block">
            <AddExpenseButton />
          </div>
        </div>
        {alerts.length ? <div className="mt-4 grid gap-2 border-t border-line pt-4">{alerts}</div> : null}
      </Panel>

      <div className="contents lg:flex lg:flex-col lg:gap-8">
        <CategoriesSection d={d} className="order-2 lg:order-none" />

        <DashSection
          title={t('recent.title')}
          className="order-4 lg:order-none"
          action={<ActionLink to="/expenses">{t('recent.all')}</ActionLink>}
        >
          {d.recent.length === 0 ? (
            <div className="px-4">
              <EmptyState title={t('recent.empty')}>{t('recent.emptyHint')}</EmptyState>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {d.recent.map((e, i) => (
                <li key={e.id} className={i >= RECENT_MOBILE ? 'hidden lg:block' : ''}>
                  <button
                    type="button"
                    onClick={() => openEdit(e)}
                    className="grid min-h-14 w-full grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2 text-left hover:bg-accent-soft focus-visible:-outline-offset-2"
                  >
                    <span className="text-sm text-muted num">{f.dayMonth(e.spentOn)}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium" title={e.description}>
                        {e.description || categoryName(e.categoryId)}
                      </span>
                      <span className="block truncate text-sm text-muted">{categoryName(e.categoryId)}</span>
                    </span>
                    <span className="text-right text-sm font-medium num">{f.money(e.amountCents)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </DashSection>
      </div>

      <div className="contents lg:flex lg:flex-col lg:gap-8">
        <DuePayments d={d} className="order-3 lg:order-none" />
        <SavingsSection d={d} className="order-5 lg:order-none" />
        <TrendSection d={d} className="order-6 lg:order-none" />
      </div>
    </div>
  )
}
