import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { RouterLink } from '@angular/router'
import { IconComponent } from './icon.component'
import type { IconName } from './icons'

let nextId = 0
export const uid = (prefix: string) => `${prefix}-${++nextId}`

/** `<app-card>` – translucent surface, radius 28 (`variant="inner"`: radius 20, no padding, for lists). */
@Component({
  selector: 'app-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.card]': 'variant() === "card"', '[class.inner]': 'variant() === "inner"', style: 'display:block' },
  template: '<ng-content />',
})
export class CardComponent {
  readonly variant = input<'card' | 'inner'>('card')
}

/**
 * `<app-section-header title="Kategórie" link="/settings/categories" linkLabel="Upraviť" />`
 * h2 + optional action link; project custom actions as content. `headingId` for aria-labelledby.
 */
@Component({
  selector: 'app-section-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  host: { class: 'sec-h' },
  template: `
    <h2 [id]="headingId()">{{ title() }}</h2>
    @if (link()) {
      <a class="link" [routerLink]="link()">{{ linkLabel() }}</a>
    }
    <ng-content />
  `,
})
export class SectionHeaderComponent {
  readonly title = input.required<string>()
  readonly link = input<string | null>(null)
  readonly linkLabel = input('')
  readonly headingId = input<string | null>(null)
}

/**
 * `<app-list-group title="Peniaze">` rows `</app-list-group>` – optional section header + inner surface.
 * Children are usually `app-list-row` elements.
 */
@Component({
  selector: 'app-list-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SectionHeaderComponent],
  host: { style: 'display:block' },
  template: `
    @if (title()) {
      <app-section-header [title]="title()!" [headingId]="id" [link]="link()" [linkLabel]="linkLabel()" />
    }
    <section class="inner" [attr.aria-labelledby]="title() ? id : null">
      <ng-content />
    </section>
  `,
})
export class ListGroupComponent {
  readonly title = input<string | null>(null)
  readonly link = input<string | null>(null)
  readonly linkLabel = input('')
  protected readonly id = uid('lg')
}

/**
 * List row on `<a appListRow routerLink>`, `<button appListRow (click)>` or `<div appListRow>`.
 * Inputs: icon, title, subtitle, value (right aligned), chevron (default true for a/button).
 * Extra content is projected before the value (e.g. a check circle via `slot="lead"` is projected first).
 */
@Component({
  selector: 'a[appListRow], button[appListRow], div[appListRow]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'li' },
  template: `
    <ng-content select="[lead]" />
    @if (icon()) {
      <span class="ico"><app-icon [name]="icon()!" /></span>
    }
    <span class="t">
      <b>{{ title() }}</b>
      @if (subtitle()) {
        <span>{{ subtitle() }}</span>
      }
    </span>
    <ng-content />
    @if (value() !== null) {
      <span class="val num" [class.amt]="strongValue()" [class.sm]="!strongValue()" [class.muted]="!strongValue()">{{ value() }}</span>
    }
    @if (chevron()) {
      <app-icon name="chevron-right" class="muted" />
    }
  `,
})
export class ListRowComponent {
  readonly icon = input<IconName | null>(null)
  readonly title = input.required<string>()
  readonly subtitle = input<string | null>(null)
  readonly value = input<string | null>(null)
  /** Bold amount style (default) vs. small muted value (settings rows). */
  readonly strongValue = input(true)
  readonly chevron = input(false)
}

/** `<app-disclosure summary="Ako sa to počíta">content</app-disclosure>` – native details/summary. */
@Component({
  selector: 'app-disclosure',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { style: 'display:block' },
  template: `
    <details class="disclosure" [open]="open()">
      <summary><app-icon name="chevron-down" />{{ summary() }}</summary>
      <ng-content />
    </details>
  `,
})
export class DisclosureComponent {
  readonly summary = input.required<string>()
  readonly open = input(false)
}
