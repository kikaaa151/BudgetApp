import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { useData } from '../data/store'
import type { CategoryRow } from '../data/types'

export function useCategoryName(): (categoryId: string) => string {
  const { data } = useData()
  const { t } = useTranslation()
  return useCallback(
    (categoryId: string) => {
      const category = data.categories.find((c) => c.id === categoryId)
      return category ? categoryLabel(category, t) : t('categories.other')
    },
    [data.categories, t],
  )
}

export function categoryLabel(category: Pick<CategoryRow, 'key' | 'name'>, t: (key: string) => string): string {
  return category.key ? t(`categories.${category.key}`) : category.name
}
