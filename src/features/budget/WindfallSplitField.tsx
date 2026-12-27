import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormat } from '../../lib/format'
import { WINDFALL_STEP } from './forms'

interface WindfallSplitFieldProps {
  value: number
  onChange: (pct: number) => void
}

export function WindfallSplitField({ value, onChange }: WindfallSplitFieldProps) {
  const { t } = useTranslation('budget')
  const f = useFormat()
  const id = useId()
  const split = t('windfall.split', { savings: f.pct(value), spending: f.pct(100 - value) })

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <label htmlFor={id} className="text-sm font-medium">
          {t('windfall.label')}
        </label>
        <span className="font-semibold num" aria-hidden>
          {split}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={WINDFALL_STEP}
        value={value}
        aria-valuetext={split}
        aria-describedby={`${id}-hint`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="block h-11 w-full cursor-pointer accent-[var(--c-accent)]"
      />
      <div className="mt-1 flex justify-between text-xs text-muted" aria-hidden>
        <span>{t('windfall.allSpending')}</span>
        <span>{t('windfall.allSavings')}</span>
      </div>
      <p id={`${id}-hint`} className="mt-2 text-sm text-muted">
        {t('windfall.hint')}
      </p>
    </div>
  )
}
