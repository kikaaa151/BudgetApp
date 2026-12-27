import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { buildClassifier, type CategoryClassifier } from '../../ai/classifier'
import { DEFAULT_CATEGORY_KEYS, type DefaultCategoryKey } from '../../core/types'
import { useData } from '../../data/store'
import { categoryLabel } from '../../lib/categories'
import { useFormat } from '../../lib/format'
import { isIsoDate, type FieldError } from './expenseHelpers'

export function useCategoryClassifier(): CategoryClassifier {
  const { data } = useData()
  const { categories, classifier_corrections: corrections } = data
  return useMemo(() => {
    const categoryIdByKey: Partial<Record<DefaultCategoryKey, string>> = {}
    for (const c of categories) if (c.key) categoryIdByKey[c.key] = c.id
    return buildClassifier({ categoryIdByKey, corrections })
  }, [categories, corrections])
}

export function useCategoryOptions(): { value: string; label: string }[] {
  const { data } = useData()
  const { t } = useTranslation()
  return useMemo(() => {
    const rank = (key: DefaultCategoryKey | undefined) => (key ? DEFAULT_CATEGORY_KEYS.indexOf(key) : DEFAULT_CATEGORY_KEYS.length)
    return [...data.categories]
      .sort((a, b) => rank(a.key) - rank(b.key) || a.name.localeCompare(b.name))
      .map((c) => ({ value: c.id, label: categoryLabel(c, t) }))
  }, [data.categories, t])
}

export function useFieldError(): (error: FieldError | undefined | null) => string | null {
  const { t } = useTranslation()
  const f = useFormat()
  return (error) => {
    if (!error) return null
    const values = Object.fromEntries(
      Object.entries(error.values ?? {}).map(([k, v]) => [k, typeof v === 'string' && isIsoDate(v) ? f.date(v) : v]),
    )
    return t(error.key, values)
  }
}
