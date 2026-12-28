import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { IncomeEditorComponent } from '../budget/income-editor.component'
import { IncomeReceiptsComponent } from '../budget/income-receipts.component'
import { ProfilePaydayFieldComponent } from '../budget/payday-field.component'
import { settingsOverview } from './overview'
import { SettingsSubpageComponent } from './settings-layout.component'

@Component({
  selector: 'app-income-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsSubpageComponent, IncomeEditorComponent, ProfilePaydayFieldComponent, IncomeReceiptsComponent],
  styles: `
    .income {
      display: grid;
      gap: 24px;
    }
    app-profile-payday-field {
      max-width: 20rem;
    }
  `,
  template: `
    <app-settings-subpage [title]="title()" [summary]="summary()" [how]="how()">
      <div class="income">
        <app-income-editor />
        <app-profile-payday-field />
      </div>
      <app-income-receipts />
    </app-settings-subpage>
  `,
})
export default class IncomePage {
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)

  protected readonly title = computed(() => this.i18n.t('settings:rows.income'))
  protected readonly how = computed(() => [1, 2, 3].map((n) => this.i18n.t(`settings:pages.income.how${n}`)))
  protected readonly summary = computed(() => {
    const o = settingsOverview(this.store.data(), this.store.dashboard())
    return o.hasIncome
      ? this.i18n.t('settings:pages.income.summary', { amount: this.i18n.format().money(o.incomeCents) })
      : this.i18n.t('settings:pages.income.empty')
  })
}
