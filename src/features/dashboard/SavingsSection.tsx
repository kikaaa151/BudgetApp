import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import type { IsoDate } from '../../core/period'
import type { Dashboard } from '../../data/selectors'
import { useFormat } from '../../lib/format'
import { Disclosure } from '../../ui/layout'
import { EmptyState, ProgressBar, StatusNote } from '../../ui/primitives'
import { ActionLink, DashSection } from './DashSection'

function monthYear(date: IsoDate): string {
  const [year, month] = date.split('-')
  return `${Number(month)}/${year}`
}

export function SavingsSection({ d, className }: { d: Dashboard; className: string }) {
  const { t } = useTranslation('dashboard')
  const f = useFormat()
  const b = d.budget
  const w = b.windfall
  const goals = [...d.savings.allocations].sort((a, z) => z.cents - a.cents)
  const extraRows = (
    [
      [t('savings.extraFixed'), w.coveredFixedCents],
      [t('savings.extraSavings'), w.savingsCents],
      [t('savings.extraSpending'), w.spendingCents],
    ] as const
  ).filter(([, cents]) => cents > 0)

  return (
    <DashSection
      title={t('savings.title')}
      className={className}
      action={<ActionLink to="/settings/savings">{t('savings.edit')}</ActionLink>}
      footer={goals.length ? <ActionLink to="/settings/goals">{t('savings.editGoals')}</ActionLink> : null}
    >
      <div className="flex items-baseline justify-between gap-3 px-4 pt-4 pb-3">
        <div className="min-w-0">
          <p className="font-medium">{t('savings.thisMonth')}</p>
          {w.savingsCents > 0 ? <p className="text-sm text-muted num">{t('savings.extraNote', { amount: f.money(w.savingsCents) })}</p> : null}
        </div>
        <p className="shrink-0 text-lg font-semibold num">{f.money(b.savingsCents)}</p>
      </div>

      {goals.length === 0 ? (
        <div className="border-t border-line px-4">
          <EmptyState title={t('savings.noGoals')} action={<ActionLink to="/settings/goals">{t('savings.addGoal')}</ActionLink>} />
        </div>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {goals.map((a) => {
            const g = d.goals.find((x) => x.id === a.goalId)
            if (!g) return null
            const progress = g.targetCents ? (g.savedCents * 100) / g.targetCents : 100
            const values = { saved: f.money(g.savedCents), target: f.money(g.targetCents) }
            const note =
              g.kind === 'reserve' && g.reserveMonths
                ? t('savings.reserveNote', { ...values, count: g.reserveMonths })
                : g.targetDate
                  ? t('savings.goalNote', { ...values, date: f.date(g.targetDate) })
                  : t('savings.goalNoDate', values)
            return (
              <li key={g.id} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate font-medium">{g.name}</span>
                  <span className="shrink-0 text-sm font-medium num">{f.money(a.cents)}</span>
                </div>
                <ProgressBar value={progress} label={t('savings.progress', { name: g.name, pct: f.pct(Math.round(progress)) })} />
                <p className="mt-1.5 text-sm text-muted num">{note}</p>
                {a.status === 'done' ? (
                  <StatusNote tone="ok" className="mt-1">
                    {t('savings.done')}
                  </StatusNote>
                ) : a.status === 'on_track' ? (
                  <StatusNote tone="ok" className="mt-1">
                    {t('savings.onTrack')}
                  </StatusNote>
                ) : a.status === 'behind' && g.targetDate ? (
                  <StatusNote tone="warning" className="mt-1">
                    {t('savings.behind', { amount: f.money(a.shortfallCents) })}{' '}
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
            <li className="flex justify-between gap-3 px-4 py-3">
              <span>{t('savings.unassigned')}</span>
              <span className="text-sm font-medium num">{f.money(d.savings.unassignedCents)}</span>
            </li>
          ) : null}
        </ul>
      )}

      <div className="border-t border-line px-4 pb-2">
        <Disclosure summary={t('savings.how')}>
          <dl className="grid grid-cols-[1fr_auto] gap-y-1 pb-2 text-sm">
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
        </Disclosure>
      </div>
    </DashSection>
  )
}
