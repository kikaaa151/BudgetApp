import { useTranslation } from 'react-i18next'
import type { Dashboard } from '../../data/selectors'
import { useFormat } from '../../lib/format'
import { DashSection } from './DashSection'

const CURRENT_BAR = 'border border-b-0 border-accent bg-accent-soft'

export function TrendSection({ d, className }: { d: Dashboard; className: string }) {
  const { t } = useTranslation('dashboard')
  const f = useFormat()
  const complete = d.trend.slice(0, -1).filter((p) => p.spentCents > 0)
  const current = d.trend.at(-1)
  if (!current) return null
  const max = Math.max(...d.trend.map((p) => p.spentCents), d.trendAverageCents, 1) * 1.15
  const first = complete[0]
  const last = complete.at(-1)

  return (
    <DashSection title={t('trend.title')} className={className}>
      <div className="p-4">
        <p className="text-sm text-muted num">
          {first && last
            ? t('trend.summary', {
                spent: f.money(current.spentCents),
                from: f.monthShort(first.period.start),
                to: f.monthShort(last.period.start),
                average: f.money(d.trendAverageCents),
              })
            : t('trend.noHistory', { spent: f.money(current.spentCents) })}
        </p>
        <div
          role="img"
          aria-label={t('trend.chartLabel', { average: f.money(d.trendAverageCents), spent: f.money(current.spentCents) })}
          className="relative mt-6 grid h-24 grid-cols-6 items-end gap-2"
        >
          {d.trend.map((p, i) => (
            <div
              key={p.period.start}
              className={`rounded-t-[2px] ${i === d.trend.length - 1 ? CURRENT_BAR : 'bg-line-strong'}`}
              style={{ height: `${(p.spentCents / max) * 100}%` }}
            />
          ))}
          {complete.length ? (
            <div className="absolute inset-x-0 border-t border-dashed border-text" style={{ bottom: `${(d.trendAverageCents / max) * 100}%` }}>
              <span className="absolute right-0 bottom-1 bg-surface pl-1 text-xs num">{t('trend.average', { amount: f.money(d.trendAverageCents) })}</span>
            </div>
          ) : null}
        </div>
        <div className="mt-1 grid grid-cols-6 gap-2 text-center text-xs text-muted" aria-hidden>
          {d.trend.map((p, i) => (
            <span key={p.period.start}>
              {f.monthShort(p.period.start)}
              {i === d.trend.length - 1 ? '*' : ''}
            </span>
          ))}
        </div>
        <div className="mt-3 grid gap-1 text-xs text-muted">
          {first && last ? (
            <span className="flex items-center gap-2">
              <i className="inline-block h-0 w-4 border-t border-dashed border-text" aria-hidden />
              {t('trend.legendAverage', { from: f.monthShort(first.period.start), to: f.monthShort(last.period.start) })}
            </span>
          ) : null}
          <span className="flex items-center gap-2">
            <i className="inline-block h-2.5 w-4 border border-accent bg-accent-soft" aria-hidden />
            {t('trend.legendCurrent', { month: f.monthShort(current.period.start), date: f.dayMonth(d.period.end) })}
          </span>
        </div>
      </div>
    </DashSection>
  )
}
