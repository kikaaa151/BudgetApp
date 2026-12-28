import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core'
import { RouterLink } from '@angular/router'
import { ACCENT_COLORS, ACCENTS, ThemeService, type Accent } from '../services/theme.service'
import { I18n } from '../services/i18n.service'
import { IconComponent } from './icon.component'
import type { IconName } from './icons'
import { TPipe } from './pipes'

const THEME_ICON: Record<string, IconName> = { system: 'monitor', light: 'sun', dark: 'moon' }

/** `<app-theme-button />` – round button cycling system → light → dark (label "Farebný režim: …"). */
@Component({
  selector: 'app-theme-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { style: 'display:contents' },
  template: `
    <button type="button" class="round press" [attr.aria-label]="label()" [title]="label()" (click)="theme.cycleTheme()">
      <app-icon [name]="icon()" />
    </button>
  `,
})
export class ThemeButtonComponent {
  protected readonly theme = inject(ThemeService)
  private readonly i18n = inject(I18n)
  protected readonly icon = computed(() => THEME_ICON[this.theme.theme()]!)
  protected readonly label = computed(() =>
    this.i18n.t('theme.toggle', { mode: this.i18n.t(`theme.${this.theme.theme()}`), next: this.i18n.t(`theme.${this.theme.next()}`) }),
  )
}

/** `<app-accent-button />` – round palette button cycling the accent colour. */
@Component({
  selector: 'app-accent-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { style: 'display:contents' },
  template: `
    <button type="button" class="round press" [attr.aria-label]="label()" [title]="label()" (click)="theme.cycleAccent()">
      <app-icon name="palette" />
    </button>
  `,
})
export class AccentButtonComponent {
  protected readonly theme = inject(ThemeService)
  private readonly i18n = inject(I18n)
  protected readonly label = computed(() => this.i18n.t('accent.cycle', { name: this.i18n.t(`accent.${this.theme.accent()}`) }))
}

/** `<app-accent-picker />` – row of accent swatches (radio group) for the appearance settings. */
@Component({
  selector: 'app-accent-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TPipe],
  host: { class: 'palette', role: 'radiogroup', '[attr.aria-label]': 'label()' },
  template: `
    @for (a of accents; track a) {
      <button
        type="button"
        class="swatch press"
        role="radio"
        [attr.aria-checked]="theme.accent() === a"
        [attr.aria-label]="'accent.' + a | t"
        (click)="pick(a)"
      >
        <span [style.background]="colors[a]"></span>
      </button>
    }
  `,
})
export class AccentPickerComponent {
  protected readonly theme = inject(ThemeService)
  protected readonly accents = ACCENTS
  protected readonly colors = ACCENT_COLORS
  private readonly i18n = inject(I18n)
  protected readonly label = computed(() => this.i18n.t('accent.label'))

  protected pick(accent: Accent): void {
    this.theme.setAccent(accent)
  }
}

/**
 * `<app-page-header title="Prehľad" [back]="'/settings'" />` – page h1 with accent + theme buttons
 * (as in the mockup). `back` shows a round back link before the title. Extra buttons can be projected.
 */
@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent, ThemeButtonComponent, AccentButtonComponent, TPipe],
  host: { class: 'page-top' },
  template: `
    @if (back()) {
      <a class="round press back" [routerLink]="back()" [attr.aria-label]="backLabel() ?? ('actions.back' | t)">
        <app-icon name="arrow-left" />
      </a>
    }
    <h1>{{ title() }}</h1>
    <ng-content />
    @if (controls()) {
      <app-accent-button />
      <app-theme-button />
    }
  `,
})
export class PageHeaderComponent {
  readonly title = input.required<string>()
  readonly back = input<string | null>(null)
  readonly backLabel = input<string | null>(null)
  /** Show the accent and theme buttons (default true). */
  readonly controls = input(true)
}
