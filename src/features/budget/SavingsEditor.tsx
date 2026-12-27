import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { computeBudget, type Suggestion } from '../../core/budget'
import { MAX_SAVINGS_PCT, MIN_SAVINGS_PCT } from '../../core/types'
import { budgetInput } from '../../data/selectors'
import { useData } from '../../data/store'
import { useFormat } from '../../lib/format'
import { Button } from '../../ui/Button'
import { Panel, RangeField } from '../../ui/layout'
import { StatusNote } from '../../ui/primitives'
import { SAVINGS_PRESETS, usefulSuggestions } from './forms'

interface SavingsEditorProps {
  value: number
  onChange: (pct: number) => void
}

export function SavingsEditor({ value, onChange }: SavingsEditorProps) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const { data } = useData()
  const budget = useMemo(() => {
    try {
      return computeBudget({ ...budgetInput(data), savingsPct: value })
    } catch {
      return null
    }
  }, [data, value])
  const hasIncome = data.income_sources.length > 0

  const suggestion = (s: Suggestion) =>
    s.kind === 'lower_savings' ? t('savings.suggest.lower_savings', { pct: f.pct(s.pct) }) : t(`savings.suggest.${s.kind}`, { amount: f.money(s.cents) })

  return (
    <div className="grid gap-4">
      <RangeField
        label={t('savings.label')}
        min={MIN_SAVINGS_PCT}
        max={MAX_SAVINGS_PCT}
        value={value}
        onChange={onChange}
        valueText={f.pct(value)}
        minLabel={f.pct(MIN_SAVINGS_PCT)}
        maxLabel={f.pct(MAX_SAVINGS_PCT)}
      />

      <div role="group" aria-label={t('savings.presets')} className="flex flex-wrap gap-2">
        {SAVINGS_PRESETS.map((pct) => (
          <Button
            key={pct}
            aria-pressed={value === pct}
            onClick={() => onChange(pct)}
            className={`min-w-16 num ${value === pct ? 'border-accent! bg-accent-soft! font-semibold text-accent!' : ''}`}
          >
            {f.pct(pct)}
          </Button>
        ))}
      </div>

      {!hasIncome || !budget ? (
        <StatusNote tone="info">{t('savings.noIncome')}</StatusNote>
      ) : (
        <div aria-live="polite">
          <Panel className="overflow-hidden">
            <dl className="grid grid-cols-[1fr_auto] text-sm [&>*]:py-2">
              <dt className="pl-4">{t('savings.income')}</dt>
              <dd className="pr-4 pl-3 text-right num">{f.money(budget.incomeCents)}</dd>
              <dt className="border-t border-line pl-4">{t('savings.fixed')}</dt>
              <dd className="border-t border-line pr-4 pl-3 text-right num">{f.signedMoney(-budget.fixedCents)}</dd>
              <dt className="border-t border-line pl-4">{t('savings.savings', { pct: f.pct(budget.savingsPct) })}</dt>
              <dd className="border-t border-line pr-4 pl-3 text-right num">{f.signedMoney(-budget.savingsCents)}</dd>
              <dt className="border-t border-line-strong pl-4 text-base font-semibold">{t('savings.spendable')}</dt>
              <dd className="border-t border-line-strong pr-4 pl-3 text-right text-base font-semibold num">{f.money(budget.spendableCents)}</dd>
            </dl>
          </Panel>
          {budget.status === 'ok' ? null : (
            <div className="mt-3 grid gap-2">
              <StatusNote tone={budget.status === 'reduced_savings' ? 'warning' : 'danger'}>
                {t(`savings.status.${budget.status}`, {
                  requested: f.pct(budget.requestedSavingsPct),
                  max: f.pct(budget.maxSavingsPct),
                  savings: f.money(budget.savingsCents),
                  amount: f.money(budget.shortfallCents),
                })}
              </StatusNote>
              {usefulSuggestions(budget).length ? (
                <div className="text-sm">
                  <p className="font-medium">{t('savings.suggestTitle')}</p>
                  <ul className="mt-1 list-disc pl-5 text-muted">
                    {usefulSuggestions(budget).map((s) => (
                      <li key={s.kind}>{suggestion(s)}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {budget.status === 'reduced_savings' ? (
                <Button className="justify-self-start" onClick={() => onChange(budget.maxSavingsPct)}>
                  {t('savings.applyMax', { pct: f.pct(budget.maxSavingsPct) })}
                </Button>
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
