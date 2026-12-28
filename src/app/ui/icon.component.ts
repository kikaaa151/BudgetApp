import { ChangeDetectionStrategy, Component, effect, ElementRef, inject, input } from '@angular/core'
import { createElement } from 'lucide'
import { ICONS, type IconName } from './icons'

/** `<app-icon name="plus" [size]="20" />` – decorative lucide icon (aria-hidden). Names: see icons.ts. */
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
  host: { 'aria-hidden': 'true', style: 'display:contents' },
})
export class IconComponent {
  readonly name = input.required<IconName>()
  readonly size = input(20)
  /** Extra classes on the <svg>, e.g. "spin". */
  readonly svgClass = input('')

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)

  constructor() {
    effect(() => {
      const size = this.size()
      const svg = createElement(ICONS[this.name()], {
        class: `i ${this.svgClass()}`.trim(),
        width: size,
        height: size,
        style: `width:${size}px;height:${size}px`,
        'stroke-width': 1.8,
        'aria-hidden': 'true',
        focusable: 'false',
      })
      this.host.nativeElement.replaceChildren(svg)
    })
  }
}
