import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { CategoriesEditorComponent } from '../budget/categories-editor.component'
import { ensureDefaultCategories } from './ensure-default-categories'
import { settingsOverview } from './overview'
import { SettingsSubpageComponent } from './settings-layout.component'

@Component({
  selector: 'app-categories-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsSubpageComponent, CategoriesEditorComponent],
  template: `
    <app-settings-subpage [title]="title()" [summary]="summary()" [how]="how()">
      <app-categories-editor />
    </app-settings-subpage>
  `,
})
export default class CategoriesPage {
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)

  protected readonly title = computed(() => this.i18n.t('settings:rows.categories'))
  protected readonly how = computed(() => [this.i18n.t('settings:pages.categories.how1'), this.i18n.t('settings:pages.categories.how2')])
  protected readonly summary = computed(() => {
    const o = settingsOverview(this.store.data(), this.store.dashboard())
    return o.spendableCents === null
      ? this.i18n.t('settings:pages.categories.summaryNoIncome', { count: o.categoryCount })
      : this.i18n.t('settings:pages.categories.summary', { count: o.categoryCount, amount: this.i18n.format().money(o.spendableCents) })
  })

  constructor() {
    ensureDefaultCategories()
  }
}
