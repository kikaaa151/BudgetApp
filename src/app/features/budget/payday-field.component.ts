import { ChangeDetectionStrategy, Component, inject, input, model, signal } from '@angular/core'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { FieldComponent, FieldControlDirective } from '../../ui/form.components'
import { TPipe } from '../../ui/pipes'
import { clampPayday, DEFAULT_PAYDAY } from './forms'

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

/** `<app-payday-field [(value)]="day" [error]="..." />` – day of month the budget period starts. */
@Component({
  selector: 'app-payday-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FieldComponent, FieldControlDirective, TPipe],
  host: { style: 'display:block' },
  template: `
    <app-field [label]="'budget:payday.label' | t" [hint]="'budget:payday.hint' | t" [error]="error()">
      <select appControl name="payday" (change)="value.set(clamp(+$any($event.target).value))">
        @for (d of days; track d) {
          <option [value]="d" [selected]="d === clamp(value())">{{ 'budget:payday.day' | t: { day: d } }}</option>
        }
      </select>
    </app-field>
  `,
})
export class PaydayFieldComponent {
  readonly value = model.required<number>()
  readonly error = input<string | null>(null)
  protected readonly days = DAYS
  protected readonly clamp = clampPayday
}

/** Payday bound to the profile: every change is saved right away. */
@Component({
  selector: 'app-profile-payday-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PaydayFieldComponent],
  host: { style: 'display:block' },
  template: `<app-payday-field [value]="payday()" (valueChange)="change($event)" [error]="failed() ? i18n.t('common:states.saveError') : null" />`,
})
export class ProfilePaydayFieldComponent {
  private readonly store = inject(DataStore)
  protected readonly i18n = inject(I18n)
  protected readonly failed = signal(false)
  protected readonly payday = () => this.store.data().profile?.payday ?? DEFAULT_PAYDAY

  protected change(payday: number): void {
    this.failed.set(false)
    this.store.saveProfile({ payday }).catch(() => this.failed.set(true))
  }
}
