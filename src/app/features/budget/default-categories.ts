import { effect, inject, untracked } from '@angular/core'
import i18n from '../../../i18n/i18n'
import { newId } from '../../../lib/id'
import { DataStore } from '../../services/data-store'
import { buildDefaultCategories } from './forms'

/** Creates the default categories (Slovak names, like the React app) once the space is loaded and has none. Call in an injection context. */
export function ensureDefaultCategories(): void {
  const store = inject(DataStore)
  let started = false
  effect(() => {
    const empty = store.data().categories.length === 0
    if (started || !store.space() || store.status() !== 'ready' || !empty) return
    started = true
    const sk = i18n.getFixedT('sk', 'common')
    untracked(() =>
      store.save('categories', buildDefaultCategories((key) => sk(`categories.${key}`), newId)).catch(() => {
        started = false
      }),
    )
  })
}
