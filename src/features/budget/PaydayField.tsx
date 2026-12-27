import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../../data/store'
import { SelectField } from '../../ui/Field'
import { clampPayday, DEFAULT_PAYDAY } from './forms'

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

interface PaydayFieldProps {
  value: number
  onChange: (day: number) => void
  error?: string | null
}

export function PaydayField({ value, onChange, error }: PaydayFieldProps) {
  const { t } = useTranslation('budget')
  return (
    <SelectField
      label={t('payday.label')}
      hint={t('payday.hint')}
      error={error}
      value={String(clampPayday(value))}
      onChange={(e) => onChange(clampPayday(Number(e.target.value)))}
      options={DAYS.map((d) => ({ value: String(d), label: t('payday.day', { day: d }) }))}
    />
  )
}

export function ProfilePaydayField() {
  const { t } = useTranslation()
  const { data, saveProfile } = useData()
  const [failed, setFailed] = useState(false)
  const change = (payday: number) => {
    setFailed(false)
    saveProfile({ payday }).catch(() => setFailed(true))
  }
  return <PaydayField value={data.profile?.payday ?? DEFAULT_PAYDAY} onChange={change} error={failed ? t('states.saveError') : null} />
}
