import { effect, inject } from '@angular/core'
import i18n from '../../../i18n/i18n'
import { newId } from '../../../lib/id'
import { DataStore } from '../../services/data-store'
import { buildDefaultCategories } from '../budget/forms'

/**
 * Creates the default categories once when the loaded space has none (names stored in Slovak, like the React app).
 * Call from a component constructor.
 */
export function ensureDefaultCategories(): void {
  const store = inject(DataStore)
  let started = false
  effect(() => {
    if (started || !store.space() || store.status() !== 'ready' || store.data().categories.length > 0) return
    started = true
    const sk = i18n.getFixedT('sk', 'common')
    store.save('categories', buildDefaultCategories((key) => sk(`categories.${key}`), newId)).catch(() => {
      started = false
    })
  })
}
