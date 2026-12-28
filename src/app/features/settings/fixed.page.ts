import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { FixedEditorComponent } from '../budget/fixed-editor.component'
import { settingsOverview } from './overview'
import { SettingsSubpageComponent } from './settings-layout.component'

@Component({
  selector: 'app-fixed-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsSubpageComponent, FixedEditorComponent],
  template: `
    <app-settings-subpage [title]="title()" [summary]="summary()" [how]="how()">
      <app-fixed-editor />
    </app-settings-subpage>
  `,
})
export default class FixedPage {
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)

  protected readonly title = computed(() => this.i18n.t('settings:rows.fixed'))
  protected readonly how = computed(() => [this.i18n.t('settings:pages.fixed.how1'), this.i18n.t('settings:pages.fixed.how2')])
  protected readonly summary = computed(() => {
    const o = settingsOverview(this.store.data(), this.store.dashboard())
    const amount = this.i18n.format().money(o.fixedCents)
    if (!o.fixedCount) return this.i18n.t('settings:pages.fixed.empty')
    return o.unpaidCount
      ? this.i18n.t('settings:pages.fixed.summaryUnpaid', { amount, count: o.unpaidCount })
      : this.i18n.t('settings:pages.fixed.summary', { amount })
  })
}
