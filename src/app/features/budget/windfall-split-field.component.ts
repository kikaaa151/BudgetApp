import { ChangeDetectionStrategy, Component, computed, inject, model } from '@angular/core'
import { I18n } from '../../services/i18n.service'
import { PctPipe, TPipe } from '../../ui/pipes'
import { RangeFieldComponent } from './editor-kit'
import { WINDFALL_STEP } from './forms'

/** `<app-windfall-split-field [(value)]="pct" />` – share of extra irregular income that goes to savings. */
@Component({
  selector: 'app-windfall-split-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RangeFieldComponent, TPipe, PctPipe],
  host: { style: 'display:grid; gap:8px' },
  template: `
    <app-range-field
      [label]="'budget:windfall.label' | t"
      [min]="0"
      [max]="100"
      [step]="step"
      [(value)]="value"
      [valueText]="split()"
      [display]="value() | pct"
      [minLabel]="'budget:windfall.allSpending' | t"
      [maxLabel]="'budget:windfall.allSavings' | t"
    />
    <p class="sm muted">{{ 'budget:windfall.hint' | t }}</p>
  `,
})
export class WindfallSplitFieldComponent {
  readonly value = model.required<number>()
  private readonly i18n = inject(I18n)
  protected readonly step = WINDFALL_STEP
  protected readonly split = computed(() => {
    const f = this.i18n.format()
    return this.i18n.t('budget:windfall.split', { savings: f.pct(this.value()), spending: f.pct(100 - this.value()) })
  })
}
