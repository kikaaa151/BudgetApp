import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { GoalsEditorComponent } from '../budget/goals-editor.component'
import { settingsOverview } from './overview'
import { SettingsSubpageComponent } from './settings-layout.component'

@Component({
  selector: 'app-goals-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsSubpageComponent, GoalsEditorComponent],
  template: `
    <app-settings-subpage [title]="title()" [summary]="summary()" [how]="how()">
      <app-goals-editor [level]="2" />
    </app-settings-subpage>
  `,
})
export default class GoalsPage {
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)

  protected readonly title = computed(() => this.i18n.t('settings:rows.goals'))
  protected readonly how = computed(() => [this.i18n.t('settings:pages.goals.how1'), this.i18n.t('settings:pages.goals.how2')])
  protected readonly summary = computed(() => {
    const o = settingsOverview(this.store.data(), this.store.dashboard())
    const f = this.i18n.format()
    return o.goalCount
      ? this.i18n.t('settings:pages.goals.summary', { saved: f.money(o.goalSavedCents), target: f.money(o.goalTargetCents) })
      : this.i18n.t('settings:pages.goals.empty')
  })
}
