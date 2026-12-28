import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { DEFAULT_WINDFALL_SAVINGS_PCT } from '../../../core/windfall'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { ButtonComponent, DisclosureComponent, NoticeComponent, TPipe } from '../../ui'
import { DEFAULT_SAVINGS_PCT } from '../budget/forms'
import { SavingsEditorComponent } from '../budget/savings-editor.component'
import { WindfallSplitFieldComponent } from '../budget/windfall-split-field.component'
import { ensureDefaultCategories } from './ensure-default-categories'
import { settingsOverview } from './overview'
import { SettingsSubpageComponent } from './settings-layout.component'

@Component({
  selector: 'app-savings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsSubpageComponent, SavingsEditorComponent, WindfallSplitFieldComponent, DisclosureComponent, ButtonComponent, NoticeComponent, TPipe],
  styles: `
    .advanced {
      margin-top: -16px;
    }
    .advanced-body {
      padding: 8px 16px 16px;
    }
    .save {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 16px;
    }
  `,
  template: `
    <app-settings-subpage [title]="'settings:rows.savings' | t" [summary]="summary()" [how]="how()">
      <app-savings-editor [value]="pct()" (valueChange)="setPct($event)" />
      @if (overview().hasIrregular) {
        <div class="advanced">
          <app-disclosure [summary]="'settings:pages.savings.advanced' | t">
            <div class="advanced-body">
              <app-windfall-split-field [value]="windfallPct()" (valueChange)="setWindfall($event)" />
            </div>
          </app-disclosure>
        </div>
      }
      <div class="save">
        <button appBtn type="button" variant="primary" [loading]="state() === 'saving'" [disabled]="unchanged()" (click)="submit()">
          {{ 'budget:savings.save' | t }}
        </button>
        <div aria-live="polite">
          @if (state() === 'saved' && unchanged()) {
            <app-notice tone="ok">{{ 'budget:savings.saved' | t }}</app-notice>
          }
          @if (state() === 'failed') {
            <app-notice tone="danger">{{ 'states.saveError' | t }}</app-notice>
          }
        </div>
      </div>
    </app-settings-subpage>
  `,
})
export default class SavingsPage {
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)

  private readonly stored = computed(() => this.store.data().profile?.savingsPct ?? DEFAULT_SAVINGS_PCT)
  private readonly storedWindfall = computed(() => this.store.data().profile?.windfallSavingsPct ?? DEFAULT_WINDFALL_SAVINGS_PCT)
  protected readonly pct = signal(this.stored())
  protected readonly windfallPct = signal(this.storedWindfall())
  protected readonly state = signal<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  protected readonly unchanged = computed(() => this.pct() === this.stored() && this.windfallPct() === this.storedWindfall())

  protected readonly overview = computed(() => settingsOverview(this.store.data(), this.store.dashboard()))
  protected readonly how = computed(() => [this.i18n.t('settings:pages.savings.how1'), this.i18n.t('settings:pages.savings.how2')])
  protected readonly summary = computed(() => {
    const o = this.overview()
    const f = this.i18n.format()
    return o.savingsCents === null
      ? this.i18n.t('settings:pages.savings.summaryNoIncome', { pct: f.pct(o.savingsPct) })
      : this.i18n.t('settings:pages.savings.summary', { pct: f.pct(o.savingsPct), amount: f.money(o.savingsCents) })
  })

  constructor() {
    ensureDefaultCategories()
  }

  protected setPct(value: number): void {
    this.pct.set(value)
    this.state.set('idle')
  }

  protected setWindfall(value: number): void {
    this.windfallPct.set(value)
    this.state.set('idle')
  }

  protected async submit(): Promise<void> {
    this.state.set('saving')
    try {
      await this.store.saveProfile({ savingsPct: this.pct(), windfallSavingsPct: this.windfallPct() })
      this.state.set('saved')
    } catch {
      this.state.set('failed')
    }
  }
}
