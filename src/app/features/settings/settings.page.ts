import { NgTemplateOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { RouterLink } from '@angular/router'
import { env } from '../../../environments/env'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { ThemeService } from '../../services/theme.service'
import {
  AccentPickerComponent,
  ListGroupComponent,
  ListRowComponent,
  PageHeaderComponent,
  SectionHeaderComponent,
  ToggleComponent,
  TPipe,
} from '../../ui'
import { settingsOverview } from './overview'

/** Row value; `extra` goes on a second line below 640px so a long value never squeezes the row title. */
interface RowValue {
  main: string
  extra?: string
  warn?: boolean
  sep?: string
}

@Component({
  selector: 'app-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    PageHeaderComponent,
    ListGroupComponent,
    ListRowComponent,
    SectionHeaderComponent,
    ToggleComponent,
    AccentPickerComponent,
    TPipe,
  ],
  styles: `
    :host {
      display: block;
    }
    .cols {
      display: grid;
      align-items: start;
    }
    .val {
      flex: none;
      max-width: 55%;
      text-align: right;
    }
    .email {
      display: inline-block;
      max-width: 10rem;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      vertical-align: bottom;
    }
    .extra {
      display: block;
    }
    .sep {
      display: none;
    }
    .look {
      display: grid;
      gap: 14px;
    }
    .look-row {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .look-row span {
      flex: 1;
      font-weight: 600;
    }
    .look-label {
      font-size: var(--fs-sm);
      font-weight: 600;
      margin-bottom: 8px;
    }
    footer {
      display: grid;
      gap: 4px;
      margin: 24px 4px 0;
      font-size: var(--fs-sm);
      color: var(--muted);
    }
    @media (min-width: 640px) {
      .extra,
      .sep {
        display: inline;
      }
      .email {
        max-width: 20rem;
      }
    }
    @media (min-width: 1024px) {
      .cols {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        column-gap: 24px;
        max-width: 1040px;
      }
    }
  `,
  template: `
    <app-page-header [title]="'settings:title' | t" />
    <div class="cols enter">
      <div style="--i: 0">
        <app-list-group [title]="'settings:groups.money' | t">
          <a appListRow routerLink="/settings/accounts" icon="landmark" [title]="'settings:rows.accounts' | t" [chevron]="true">
            <ng-container *ngTemplateOutlet="value; context: { $implicit: v().accounts }" />
          </a>
          <a appListRow routerLink="/settings/income" icon="wallet" [title]="'settings:rows.income' | t" [chevron]="true">
            <ng-container *ngTemplateOutlet="value; context: { $implicit: v().income }" />
          </a>
          <a appListRow routerLink="/settings/fixed" icon="calendar-clock" [title]="'settings:rows.fixed' | t" [chevron]="true">
            <ng-container *ngTemplateOutlet="value; context: { $implicit: v().fixed }" />
          </a>
          <a appListRow routerLink="/settings/savings" icon="piggy-bank" [title]="'settings:rows.savings' | t" [chevron]="true">
            <ng-container *ngTemplateOutlet="value; context: { $implicit: v().savings }" />
          </a>
          <a appListRow routerLink="/settings/goals" icon="target" [title]="'settings:rows.goals' | t" [chevron]="true">
            <ng-container *ngTemplateOutlet="value; context: { $implicit: v().goals }" />
          </a>
          <a appListRow routerLink="/settings/categories" icon="sliders" [title]="'settings:rows.categories' | t" [chevron]="true">
            <ng-container *ngTemplateOutlet="value; context: { $implicit: v().categories }" />
          </a>
        </app-list-group>

        <app-list-group [title]="'settings:groups.expenses' | t">
          <a appListRow routerLink="/expenses/recurring" icon="repeat" [title]="'settings:rows.recurring' | t" [chevron]="true">
            <ng-container *ngTemplateOutlet="value; context: { $implicit: v().recurring }" />
          </a>
          <a
            appListRow
            routerLink="/expenses/import"
            icon="file-up"
            [title]="'settings:rows.import' | t"
            [subtitle]="'settings:rows.importHint' | t"
            [chevron]="true"
          ></a>
        </app-list-group>
      </div>

      <div style="--i: 1">
        <section aria-labelledby="settings-look">
          <app-section-header [title]="'settings:groups.look' | t" headingId="settings-look" />
          <div class="card look">
            <div class="look-row">
              <span aria-hidden="true">{{ 'settings:appearance.darkMode' | t }}</span>
              <app-toggle [label]="'settings:appearance.darkMode' | t" [checked]="dark()" (checkedChange)="setDark($event)" />
            </div>
            <div>
              <p class="look-label" aria-hidden="true">{{ 'accent.label' | t }}</p>
              <app-accent-picker />
            </div>
          </div>
        </section>

        <app-list-group [title]="'settings:groups.app' | t">
          <a appListRow routerLink="/settings/appearance" icon="palette" [title]="'settings:rows.appearance' | t" [chevron]="true">
            <ng-container *ngTemplateOutlet="value; context: { $implicit: v().appearance }" />
          </a>
          <a appListRow routerLink="/settings/account" icon="user" [title]="'settings:rows.account' | t" [chevron]="true">
            <span class="val sm muted" [class.email]="store.space() === 'cloud'">{{ account() }}</span>
          </a>
          <a
            appListRow
            routerLink="/settings/data"
            icon="database"
            [title]="'settings:rows.data' | t"
            [subtitle]="'settings:rows.dataHint' | t"
            [chevron]="true"
          ></a>
          <a appListRow routerLink="/privacy" icon="shield" [title]="'settings:rows.privacy' | t" [chevron]="true"></a>
        </app-list-group>

        <footer>
          <p>{{ 'settings:footer.notAdvice' | t }}</p>
          <p>{{ 'settings:footer.version' | t: { version } }}</p>
        </footer>
      </div>
    </div>

    <ng-template #value let-v>
      <span class="val sm muted num"
        >{{ v.main }}
        @if (v.extra) {
          <span class="sep">{{ v.sep ?? ' · ' }}</span><span class="extra" [class.tone-warn]="v.warn">{{ v.extra }}</span>
        }
      </span>
    </ng-template>
  `,
})
export default class SettingsPage {
  protected readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  private readonly theme = inject(ThemeService)
  protected readonly version = env.version

  private readonly o = computed(() => settingsOverview(this.store.data(), this.store.dashboard()))
  protected readonly dark = computed(() => this.theme.resolved() === 'dark')

  protected readonly v = computed(() => {
    const o = this.o()
    const f = this.i18n.format()
    const t = (key: string, params?: Record<string, unknown>) => this.i18n.t(`settings:${key}`, params)
    const values: Record<'accounts' | 'income' | 'fixed' | 'savings' | 'goals' | 'categories' | 'recurring' | 'appearance', RowValue> = {
      accounts:
        o.balanceCents === null
          ? { main: t('rows.notSet') }
          : {
              main: f.signedMoney(o.balanceCents),
              extra: o.savingsBalanceCents > 0 ? t('rows.plusSavings', { amount: f.money(o.savingsBalanceCents) }) : undefined,
              sep: ' ',
            },
      income: { main: o.hasIncome ? t('rows.perMonth', { amount: f.money(o.incomeCents) }) : t('rows.notSet') },
      fixed: o.fixedCount
        ? {
            main: t('rows.perMonth', { amount: f.money(o.fixedCents) }),
            extra: o.unpaidCount ? t('rows.unpaid', { count: o.unpaidCount }) : undefined,
            warn: true,
          }
        : { main: t('rows.none') },
      savings: {
        main:
          o.savingsCents === null ? f.pct(o.savingsPct) : t('rows.savingsValue', { pct: f.pct(o.savingsPct), amount: f.money(o.savingsCents) }),
      },
      goals: { main: o.goalCount ? String(o.goalCount) : t('rows.none') },
      categories: { main: String(o.categoryCount) },
      recurring: { main: o.recurringCount ? String(o.recurringCount) : t('rows.none') },
      appearance: { main: t(`appearance.${this.theme.theme()}`), extra: this.i18n.t(`languages.${this.i18n.lang()}`) },
    }
    return values
  })

  protected readonly account = computed(() => {
    const space = this.store.space()
    if (space === 'cloud') return this.store.user()?.email ?? '—'
    return this.i18n.t(space === 'demo' ? 'settings:rows.demo' : 'settings:rows.local')
  })

  protected setDark(on: boolean): void {
    this.theme.setTheme(on ? 'dark' : 'light')
  }
}
