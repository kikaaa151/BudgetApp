import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  untracked,
} from '@angular/core'
import { I18n } from '../services/i18n.service'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * `<p [appCountUp]="cents" [format]="fn"></p>` – writes `format(value)` into the element and animates
 * from the previous value (0 on first render) over 700 ms. Without `format` the value is shown as money.
 */
@Directive({ selector: '[appCountUp]' })
export class CountUpDirective {
  readonly appCountUp = input.required<number>()
  readonly format = input<((value: number) => string) | null>(null)
  readonly duration = input(700)

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  private readonly i18n = inject(I18n)
  private from = 0
  private raf = 0

  constructor() {
    effect(() => {
      const target = this.appCountUp()
      const fmt = this.format() ?? ((v: number) => this.i18n.format().money(v))
      untracked(() => this.animate(target, fmt))
    })
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.raf))
  }

  private animate(target: number, fmt: (value: number) => string): void {
    cancelAnimationFrame(this.raf)
    const from = this.from
    this.from = target
    if (from === target || reducedMotion()) {
      this.el.textContent = fmt(target)
      return
    }
    const start = performance.now()
    const duration = this.duration()
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / duration)
      this.el.textContent = fmt(Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3))))
      if (k < 1) this.raf = requestAnimationFrame(step)
    }
    this.el.textContent = fmt(from)
    this.raf = requestAnimationFrame(step)
  }
}

/**
 * `<main appStagger>` – children rise in one after another (60 ms apart). Sets `--i` on each direct child
 * that has none; set `[style.--i]` yourself to control the order.
 */
@Directive({ selector: '[appStagger]', host: { class: 'enter' } })
export class StaggerDirective {
  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    afterNextRender(() => {
      ;[...el.children].forEach((child, i) => {
        const style = (child as HTMLElement).style
        if (!style.getPropertyValue('--i')) style.setProperty('--i', String(i))
      })
    })
  }
}

/**
 * `<app-big-amount [cents]="d.todayCents" />` – large thin tabular amount with count-up.
 * size: 'hero' (52/64px) or 'md' (28px). `labelledBy` links it to a visible label.
 */
@Component({
  selector: 'app-big-amount',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CountUpDirective],
  host: { style: 'display:block' },
  template: `
    @if (countUp()) {
      <p class="num" [class.big]="size() === 'hero'" [class.big-md]="size() === 'md'" [appCountUp]="cents()" [attr.aria-label]="text()"></p>
    } @else {
      <p class="num" [class.big]="size() === 'hero'" [class.big-md]="size() === 'md'">{{ text() }}</p>
    }
  `,
})
export class BigAmountComponent {
  readonly cents = input.required<number>()
  readonly size = input<'hero' | 'md'>('hero')
  readonly countUp = input(true)
  private readonly i18n = inject(I18n)
  protected readonly text = computed(() => this.i18n.format().money(this.cents()))
}
