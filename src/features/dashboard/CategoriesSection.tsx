import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CategoryPace } from '../../core/pacing'
import type { Dashboard } from '../../data/selectors'
import { useCategoryName } from '../../lib/categories'
import { useFormat } from '../../lib/format'
import { EmptyState, ProgressBar, StatusNote } from '../../ui/primitives'
import { ActionLink, DashSection } from './DashSection'

const MOBILE_EXTRA = 3

type Row = CategoryPace & { from: string[]; to: string[] }

function CategoryNote({ c }: { c: Row }) {
  const { t } = useTranslation('dashboard')
  const f = useFormat()
  if (c.alert === 'exceeded') return <StatusNote tone="danger">{t('categories.exceeded', { amount: f.money(c.overspentCents) })}</StatusNote>
  if (c.originalOverspentCents > 0 && c.from.length)
    return <span className="truncate text-muted num">{t('categories.received', { amount: f.money(c.adjustedLimitCents - c.limitCents), from: c.from.join(', ') })}</span>
  if (c.alert === 'exhausted') return <StatusNote tone="warning">{t('categories.exhausted')}</StatusNote>
  if (c.alert === 'warning') return <StatusNote tone="warning">{t('categories.warning', { pct: f.pct(c.usedPct) })}</StatusNote>
  if (c.to.length)
    return <span className="truncate text-muted num">{t('categories.gave', { amount: f.money(c.limitCents - c.adjustedLimitCents), to: c.to.join(', ') })}</span>
  return <span />
}

export function CategoriesSection({ d, className }: { d: Dashboard; className: string }) {
  const { t } = useTranslation('dashboard')
  const f = useFormat()
  const categoryName = useCategoryName()
  const [showAll, setShowAll] = useState(false)

  const categories: Row[] = d.categoriesByUsage.map((c) => ({
    ...c,
    from: d.pace.transfers.filter((tr) => tr.toCategoryId === c.categoryId).map((tr) => categoryName(tr.fromCategoryId)),
    to: d.pace.transfers.filter((tr) => tr.fromCategoryId === c.categoryId).map((tr) => categoryName(tr.toCategoryId)),
  }))
  const important = categories.filter((c) => c.alert !== 'none' || c.originalOverspentCents > 0)
  const visible = new Set([...important, ...categories.filter((c) => !important.includes(c)).slice(0, MOBILE_EXTRA)].map((c) => c.categoryId))
  const hiddenCount = categories.length - visible.size

  return (
    <DashSection
      title={t('categories.title')}
      className={className}
      action={<ActionLink to="/settings/categories">{t('categories.edit')}</ActionLink>}
      footer={
        hiddenCount > 0 ? (
          <button
            type="button"
            className="inline-flex min-h-11 items-center text-sm font-medium text-accent lg:hidden"
            aria-expanded={showAll}
            aria-controls="dashboard-categories"
            onClick={() => setShowAll((v) => !v)}
          >
            {showAll ? t('common:actions.showLess') : t('common:actions.showMore', { count: hiddenCount })}
          </button>
        ) : null
      }
    >
      {categories.length === 0 ? (
        <div className="px-4">
          <EmptyState title={t('categories.empty')} />
        </div>
      ) : (
        <ul className="divide-y divide-line" id="dashboard-categories">
          {categories.map((c) => {
            const name = categoryName(c.categoryId)
            const tone = c.alert === 'exceeded' ? 'danger' : c.originalOverspentCents > 0 || c.alert === 'none' ? undefined : 'warning'
            return (
              <li key={c.categoryId} className={`px-4 py-3 ${!showAll && !visible.has(c.categoryId) ? 'hidden lg:block' : ''}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate font-medium">{name}</span>
                  <span className="shrink-0 text-sm num">
                    <span className="font-medium">{f.money(c.spentCents)}</span>{' '}
                    <span className="text-muted">{t('categories.of', { limit: f.money(c.adjustedLimitCents) })}</span>
                  </span>
                </div>
                <ProgressBar value={c.usedPct} tone={tone} label={t('categories.progress', { name, pct: f.pct(c.usedPct) })} />
                <div className="mt-1.5 flex items-start justify-between gap-3 text-sm">
                  <CategoryNote c={c} />
                  {c.alert !== 'exceeded' ? (
                    <span className="shrink-0 text-muted num">{t('categories.remaining', { amount: f.money(c.remainingCents) })}</span>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </DashSection>
  )
}
