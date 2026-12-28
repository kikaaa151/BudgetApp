import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { DisclosureComponent, PageHeaderComponent, SectionHeaderComponent, TPipe, uid } from '../../ui'

/**
 * Frame of a settings subpage: header with a back link to /settings, a live summary,
 * the content and an optional collapsed "How it works" explanation (one paragraph per item).
 */
@Component({
  selector: 'app-settings-subpage',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeaderComponent, DisclosureComponent, TPipe],
  host: { class: 'settings-sub' },
  styles: `
    :host {
      display: block;
      max-width: 720px;
    }
    .summary {
      margin: 4px 4px 0;
      color: var(--muted);
    }
    .body {
      display: grid;
      gap: 32px;
      margin-top: 24px;
    }
    .how {
      margin-top: 32px;
      border-top: 1px solid var(--line);
      padding-top: 8px;
    }
    .how-text {
      display: grid;
      gap: 8px;
      max-width: 65ch;
      padding: 0 16px 16px;
      font-size: var(--fs-sm);
      color: var(--muted);
    }
  `,
  template: `
    <app-page-header [title]="title()" back="/settings" [backLabel]="'settings:title' | t" />
    <p class="summary" aria-live="polite">{{ summary() }}</p>
    <div class="body enter">
      <ng-content />
    </div>
    @if (how().length) {
      <div class="how">
        <app-disclosure [summary]="'settings:howItWorks' | t">
          <div class="how-text">
            @for (text of how(); track $index) {
              <p>{{ text }}</p>
            }
          </div>
        </app-disclosure>
      </div>
    }
  `,
})
export class SettingsSubpageComponent {
  readonly title = input.required<string>()
  readonly summary = input.required<string>()
  readonly how = input<readonly string[]>([])
}

/** `<app-sub-section title="Synchronizácia">…</app-sub-section>` – h2 section inside a subpage. */
@Component({
  selector: 'app-sub-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SectionHeaderComponent],
  styles: `
    :host {
      display: block;
    }
    .sec-h {
      margin-top: 0;
    }
  `,
  template: `
    <section [attr.aria-labelledby]="id">
      <app-section-header [title]="title()" [headingId]="id"><ng-content select="[action]" /></app-section-header>
      <ng-content />
    </section>
  `,
})
export class SubSectionComponent {
  readonly title = input.required<string>()
  protected readonly id = uid('sub')
}
