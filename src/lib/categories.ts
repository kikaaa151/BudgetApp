import type { CategoryRow } from '../data/types'

export function categoryLabel(category: Pick<CategoryRow, 'key' | 'name'>, t: (key: string) => string): string {
  return category.key ? t(`categories.${category.key}`) : category.name
}

/** Display name of a category id; unknown ids fall back to "other". */
export function categoryName(categories: readonly CategoryRow[], categoryId: string, t: (key: string) => string): string {
  const category = categories.find((c) => c.id === categoryId)
  return category ? categoryLabel(category, t) : t('categories.other')
}
