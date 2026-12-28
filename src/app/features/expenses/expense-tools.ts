import { computed, inject, type Signal } from '@angular/core'
import { buildClassifier, type CategoryClassifier } from '../../../ai/classifier'
import { DEFAULT_CATEGORY_KEYS, type DefaultCategoryKey } from '../../../core/types'
import { categoryLabel } from '../../../lib/categories'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { categoryIcon, type IconName } from '../../ui'
import { isIsoDate, type FieldError } from './expenseHelpers'

export interface CategoryOption {
  value: string
  label: string
  icon: IconName
}

/** Category classifier trained on the seed data and the user's corrections. Call in an injection context. */
export function injectClassifier(): Signal<CategoryClassifier> {
  const store = inject(DataStore)
  const categories = computed(() => store.data().categories)
  const corrections = computed(() => store.data().classifier_corrections)
  return computed(() => {
    const categoryIdByKey: Partial<Record<DefaultCategoryKey, string>> = {}
    for (const c of categories()) if (c.key) categoryIdByKey[c.key] = c.id
    return buildClassifier({ categoryIdByKey, corrections: corrections() })
  })
}

/** Categories in default order (built-in first, then custom ones alphabetically). */
export function injectCategoryOptions(): Signal<CategoryOption[]> {
  const store = inject(DataStore)
  const i18n = inject(I18n)
  return computed(() => {
    const rank = (key: DefaultCategoryKey | undefined) => (key ? DEFAULT_CATEGORY_KEYS.indexOf(key) : DEFAULT_CATEGORY_KEYS.length)
    i18n.lang()
    return [...store.data().categories]
      .sort((a, b) => rank(a.key) - rank(b.key) || a.name.localeCompare(b.name))
      .map((c) => ({ value: c.id, label: categoryLabel(c, (k) => i18n.t(k)), icon: categoryIcon(c.key) }))
  })
}

/** Translates a validation error; ISO dates in its values are formatted for the current language. */
export function fieldErrorText(i18n: I18n, error: FieldError | undefined | null): string | null {
  if (!error) return null
  const f = i18n.format()
  const values = Object.fromEntries(
    Object.entries(error.values ?? {}).map(([k, v]) => [k, typeof v === 'string' && isIsoDate(v) ? f.date(v) : v]),
  )
  return i18n.t(error.key, values)
}

/** Focuses the control of the first invalid field (`[data-field="name"]` wrapper or `[name="name"]`). */
export function focusFirstInvalid(root: HTMLElement | undefined, order: readonly string[], errors: Partial<Record<string, unknown>>): void {
  const first = order.find((k) => errors[k])
  if (!first || !root) return
  const target =
    root.querySelector<HTMLElement>(`[data-field="${first}"] input, [data-field="${first}"] select, [data-field="${first}"] [tabindex="0"]`) ??
    root.querySelector<HTMLElement>(`[name="${first}"]`)
  target?.focus()
}
