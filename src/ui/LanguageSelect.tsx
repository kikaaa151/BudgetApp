import { useTranslation } from 'react-i18next'
import { LANGUAGES, setLanguage } from '../i18n'
import type { Language } from '../data/types'
import { SelectField } from './Field'

export function LanguageSelect({ onChange }: { onChange?: (lng: Language) => void }) {
  const { t, i18n } = useTranslation()
  return (
    <SelectField
      label={t('start.language')}
      value={i18n.language}
      options={LANGUAGES.map((l) => ({ value: l, label: t(`languages.${l}`) }))}
      onChange={(e) => {
        const lng = e.target.value as Language
        setLanguage(lng)
        onChange?.(lng)
      }}
    />
  )
}
