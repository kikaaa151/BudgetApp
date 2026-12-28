import { computed, Injectable, signal } from '@angular/core'
import type { Language } from '../../data/types'
import { formatters, type Formatters } from '../../lib/format'
import { categoryName } from '../../lib/categories'
import i18n, { LANGUAGES, setLanguage } from '../../i18n/i18n'
import type { CategoryRow } from '../../data/types'

export type TParams = Record<string, unknown>

/** Reactive wrapper around the i18next instance. Reading `t()` or `format()` inside a template or computed tracks the language. */
@Injectable({ providedIn: 'root' })
export class I18n {
  readonly languages = LANGUAGES
  readonly lang = signal<Language>(i18n.language as Language)
  readonly format = computed<Formatters>(() => formatters(this.lang()))

  constructor() {
    i18n.on('languageChanged', (lng) => this.lang.set(lng as Language))
  }

  /** `t('dashboard:todayTitle')`, `t('actions.save')` (common namespace by default). */
  t(key: string, params?: TParams): string {
    this.lang()
    return String(i18n.t(key, params as never))
  }

  setLanguage(lng: Language): void {
    setLanguage(lng)
  }

  categoryName(categories: readonly CategoryRow[], id: string): string {
    this.lang()
    return categoryName(categories, id, (key) => i18n.t(key))
  }
}
