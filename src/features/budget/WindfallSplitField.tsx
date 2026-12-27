import { useTranslation } from 'react-i18next'
import { useFormat } from '../../lib/format'
import { RangeField } from '../../ui/layout'
import { WINDFALL_STEP } from './forms'

interface WindfallSplitFieldProps {
  value: number
  onChange: (pct: number) => void
}

export function WindfallSplitField({ value, onChange }: WindfallSplitFieldProps) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const split = t('windfall.split', { savings: f.pct(value), spending: f.pct(100 - value) })

  return (
    <div className="grid gap-2">
      <RangeField
        label={t('windfall.label')}
        min={0}
        max={100}
        step={WINDFALL_STEP}
        value={value}
        onChange={onChange}
        valueText={split}
        display={f.pct(value)}
        minLabel={t('windfall.allSpending')}
        maxLabel={t('windfall.allSavings')}
      />
      <p className="text-sm text-muted">{t('windfall.hint')}</p>
    </div>
  )
}
