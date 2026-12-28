import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import type { Theme } from '../../../lib/theme'
import type { Language } from '../../../data/types'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { ThemeService } from '../../services/theme.service'
import { AccentPickerComponent, IconComponent, LanguageSelectComponent, NoticeComponent, TPipe, type IconName } from '../../ui'
import { SettingsSubpageComponent, SubSectionComponent } from './settings-layout.component'

const THEMES: readonly { value: Theme; icon: IconName }[] = [
  { value: 'system', icon: 'monitor' },
  { value: 'light', icon: 'sun' },
  { value: 'dark', icon: 'moon' },
]

@Component({
  selector: 'app-appearance-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsSubpageComponent, SubSectionComponent, AccentPickerComponent, LanguageSelectComponent, NoticeComponent, IconComponent, TPipe],
  styles: `
    fieldset {
      border: 0;
      padding: 0;
      min-width: 0;
    }
    legend {
      padding: 0;
    }
    .li {
      cursor: pointer;
    }
    .li:hover {
      background: var(--surface);
    }
    .li:focus-within {
      outline: 2px solid var(--acc-ink);
      outline-offset: -2px;
    }
    .radio {
      appearance: none;
      flex: none;
      width: 26px;
      height: 26px;
      margin: 0 9px;
      border-radius: 50%;
      border: 2px solid var(--muted);
      display: grid;
      place-items: center;
      cursor: pointer;
      transition: border-color var(--t-med);
    }
    .radio::after {
      content: '';
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: var(--on-acc);
      transform: scale(0);
      transition: transform var(--t-fast) var(--ease-spring);
    }
    .radio:checked {
      background: var(--acc);
      border-color: var(--acc);
    }
    .radio:checked::after {
      transform: scale(1);
    }
    .radio:focus-visible {
      outline: none;
    }
    .lang {
      max-width: 360px;
    }
  `,
  template: `
    <app-settings-subpage [title]="'settings:rows.appearance' | t" [summary]="summary()">
      <app-sub-section [title]="'settings:appearance.theme' | t">
        <fieldset>
          <legend class="sr-only">{{ 'settings:appearance.theme' | t }}</legend>
          <div class="inner">
            @for (o of themes; track o.value) {
              <label class="li">
                <span class="ico"><app-icon [name]="o.icon" /></span>
                <span class="t"><b>{{ 'settings:appearance.' + o.value | t }}</b></span>
                <input
                  class="radio"
                  type="radio"
                  name="theme"
                  [value]="o.value"
                  [checked]="theme.theme() === o.value"
                  (change)="theme.setTheme(o.value)"
                />
              </label>
            }
          </div>
        </fieldset>
      </app-sub-section>

      <app-sub-section [title]="'accent.label' | t">
        <app-accent-picker />
      </app-sub-section>

      <app-sub-section [title]="'start.language' | t">
        <div class="lang">
          <app-language-select (changed)="saveLanguage($event)" />
          @if (languageError()) {
            <app-notice tone="danger" role="alert" style="margin-top: 8px">{{ 'settings:language.saveError' | t }}</app-notice>
          }
        </div>
      </app-sub-section>
    </app-settings-subpage>
  `,
})
export default class AppearancePage {
  protected readonly theme = inject(ThemeService)
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly themes = THEMES
  protected readonly languageError = signal(false)

  protected readonly summary = computed(() =>
    this.i18n.t('settings:pages.appearance.summary', {
      theme: this.i18n.t(`settings:appearance.${this.theme.theme()}`),
      language: this.i18n.t(`languages.${this.i18n.lang()}`),
    }),
  )

  protected saveLanguage(language: Language): void {
    this.languageError.set(false)
    this.store.saveProfile({ language }).catch(() => this.languageError.set(true))
  }
}
