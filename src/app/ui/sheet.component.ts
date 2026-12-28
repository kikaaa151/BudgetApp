import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core'
import { ButtonComponent } from './button.component'
import { IconComponent } from './icon.component'
import { uid } from './layout.components'
import { TPipe } from './pipes'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))

/**
 * Bottom sheet on mobile, centred dialog on desktop (≥1024px).
 * `<app-sheet [open]="open()" title="Pridať výdavok" (closeRequest)="open.set(false)">body<div sheet-actions>buttons</div></app-sheet>`
 * Focus is trapped while open, Escape / scrim / close button emit `closeRequest`, focus returns to the opener.
 * Projected content is created by the parent even when closed – wrap heavy content in `@if`.
 */
@Component({
  selector: 'app-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, TPipe],
  template: `
    @if (mounted()) {
      <div class="sheet-host" [class.open]="shown()">
        <div class="scrim" (click)="closeRequest.emit()"></div>
        <div
          #panel
          class="sheet"
          role="dialog"
          aria-modal="true"
          tabindex="-1"
          [attr.aria-labelledby]="id"
          (keydown)="onKey($event)"
        >
          <div class="grab" aria-hidden="true"></div>
          <div class="sheet-top">
            <h2 [id]="id">{{ title() }}</h2>
            <button type="button" class="round press" [attr.aria-label]="'actions.close' | t" (click)="closeRequest.emit()">
              <app-icon name="x" />
            </button>
          </div>
          <ng-content />
          <ng-content select="[sheet-actions]" />
        </div>
      </div>
    }
  `,
})
export class SheetComponent {
  readonly open = input.required<boolean>()
  readonly title = input.required<string>()
  readonly closeRequest = output<void>()

  protected readonly id = uid('sheet')
  protected readonly mounted = signal(false)
  protected readonly shown = signal(false)
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel')
  private opener: HTMLElement | null = null
  private run = 0

  constructor() {
    effect(() => {
      const open = this.open()
      untracked(() => void (open ? this.show() : this.hide()))
    })
  }

  private async show(): Promise<void> {
    const run = ++this.run
    this.opener = document.activeElement as HTMLElement | null
    this.mounted.set(true)
    document.documentElement.style.overflow = 'hidden'
    await frame()
    if (run !== this.run) return
    this.shown.set(true)
    const panel = this.panel()?.nativeElement
    const first = panel?.querySelector<HTMLElement>('input, select, textarea') ?? panel
    first?.focus({ preventScroll: true })
  }

  private async hide(): Promise<void> {
    if (!this.mounted()) return
    const run = ++this.run
    this.shown.set(false)
    await new Promise((resolve) => window.setTimeout(resolve, reducedMotion() ? 0 : 380))
    if (run !== this.run) return
    this.mounted.set(false)
    document.documentElement.style.overflow = ''
    if (this.opener?.isConnected) this.opener.focus({ preventScroll: true })
    this.opener = null
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.stopPropagation()
      this.closeRequest.emit()
      return
    }
    if (event.key !== 'Tab') return
    const panel = this.panel()?.nativeElement
    if (!panel) return
    const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null)
    const first = items[0]
    const last = items.at(-1)
    if (!first || !last) return
    if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }
}

/**
 * `<app-confirm [open]="ask()" title="Zmazať?" message="..." confirmLabel="Zmazať" [danger]="true" [busy]="busy()"
 *   (confirm)="doIt()" (cancel)="ask.set(false)" />`
 */
@Component({
  selector: 'app-confirm',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SheetComponent, ButtonComponent, TPipe],
  template: `
    <app-sheet [open]="open()" [title]="title()" (closeRequest)="cancel.emit()">
      @if (message()) {
        <p class="muted">{{ message() }}</p>
      }
      <ng-content />
      <div sheet-actions>
        <button appBtn variant="ghost" type="button" [disabled]="busy()" (click)="cancel.emit()">{{ cancelLabel() ?? ('actions.cancel' | t) }}</button>
        <button appBtn type="button" [variant]="danger() ? 'danger' : 'primary'" [loading]="busy()" (click)="confirm.emit()">
          {{ confirmLabel() }}
        </button>
      </div>
    </app-sheet>
  `,
})
export class ConfirmDialogComponent {
  readonly open = input.required<boolean>()
  readonly title = input.required<string>()
  readonly message = input<string | null>(null)
  readonly confirmLabel = input.required<string>()
  readonly cancelLabel = input<string | null>(null)
  readonly danger = input(false)
  readonly busy = input(false)
  readonly confirm = output<void>()
  readonly cancel = output<void>()
}
