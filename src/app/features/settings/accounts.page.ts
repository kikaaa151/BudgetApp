import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { AccountsEditorComponent } from '../budget/accounts-editor.component'
import { settingsOverview } from './overview'
import { SettingsSubpageComponent } from './settings-layout.component'

@Component({
  selector: 'app-accounts-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsSubpageComponent, AccountsEditorComponent],
  template: `
    <app-settings-subpage [title]="title()" [summary]="summary()" [how]="how()">
      <app-accounts-editor />
    </app-settings-subpage>
  `,
})
export default class AccountsPage {
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)

  protected readonly title = computed(() => this.i18n.t('settings:rows.accounts'))
  protected readonly how = computed(() => [1, 2, 3].map((n) => this.i18n.t(`settings:pages.accounts.how${n}`)))
  protected readonly summary = computed(() => {
    const o = settingsOverview(this.store.data(), this.store.dashboard())
    const empty = this.i18n.t('settings:pages.accounts.empty')
    if (o.balanceCents === null) return empty
    const f = this.i18n.format()
    const parts = [
      o.spendableCount ? this.i18n.t('settings:pages.accounts.summary', { count: o.spendableCount, amount: f.signedMoney(o.balanceCents) }) : null,
      o.savingsBalanceCents > 0 ? this.i18n.t('settings:pages.accounts.savingsSummary', { amount: f.money(o.savingsBalanceCents) }) : null,
    ]
    return parts.filter(Boolean).join(' ') || empty
  })
}
