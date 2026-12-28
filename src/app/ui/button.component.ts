import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core'
import { IconComponent } from './icon.component'
import type { IconName } from './icons'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

/**
 * `<button appBtn variant="primary" icon="plus" [loading]="busy()" [disabled]="x">Text</button>`
 * Also works on `<a appBtn routerLink="...">`. Pill button, 52px high (44px with `size="sm"`).
 */
@Component({
  selector: 'button[appBtn], a[appBtn]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    '[class]': 'classes()',
    '[attr.disabled]': 'disabled() || loading() ? "" : null',
    '[attr.aria-disabled]': 'disabled() || loading() ? "true" : null',
    '[attr.aria-busy]': 'loading() ? "true" : null',
  },
  template: `
    @if (loading()) {
      <app-icon name="loader" svgClass="spin" />
    } @else if (icon()) {
      <app-icon [name]="icon()!" />
    }
    <ng-content />
  `,
})
export class ButtonComponent {
  readonly variant = input<ButtonVariant>('secondary')
  readonly size = input<'md' | 'sm'>('md')
  readonly icon = input<IconName | null>(null)
  readonly loading = input(false)
  readonly disabled = input(false)
  readonly block = input(false)

  protected readonly classes = computed(
    () => `btn btn-${this.variant()}${this.size() === 'sm' ? ' btn-sm' : ''}${this.block() ? ' btn-block' : ''}`,
  )
}
