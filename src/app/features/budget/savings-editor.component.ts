import { ChangeDetectionStrategy, Component, computed, inject, model } from '@angular/core'
import { computeBudget, type Suggestion } from '../../../core/budget'
import { MAX_SAVINGS_PCT, MIN_SAVINGS_PCT } from '../../../core/types'
import { budgetInput } from '../../../data/selectors'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { ButtonComponent } from '../../ui/button.component'
import { NoticeComponent } from '../../ui/feedback.components'
import { MoneyPipe, PctPipe, TPipe } from '../../ui/pipes'
import { RangeFieldComponent } from './editor-kit'
import { SAVINGS_PRESETS, usefulSuggestions } from './forms'

/**
 * Savings share slider (0–80 %) with 10/20/30 presets and a live preview of what is left to spend.
 * `<app-savings-editor [(value)]="pct" />` – saving is up to the caller.
 */
@Component({
  selector: 'app-savings-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RangeFieldComponent, ButtonComponent, NoticeComponent, TPipe, MoneyPipe, PctPipe],
  host: { class: 'stack' },
  template: `
    <app-range-field
      [label]="'budget:savings.label' | t"
      [min]="min"
      [max]="max"
      [(value)]="value"
      [valueText]="value() | pct"
      [minLabel]="min | pct"
      [maxLabel]="max | pct"
    />
    <div class="cats presets" role="group" [attr.aria-label]="'budget:savings.presets' | t">
      @for (p of presets; track p) {
        <button type="button" class="num press" [attr.aria-pressed]="value() === p" (click)="value.set(p)">{{ p | pct }}</button>
      }
    </div>

    @if (budget(); as b) {
      <div aria-live="polite" class="stack">
        <dl class="inner sum">
          <div><dt>{{ 'budget:savings.income' | t }}</dt><dd class="num">{{ b.incomeCents | money }}</dd></div>
          <div><dt>{{ 'budget:savings.fixed' | t }}</dt><dd class="num">{{ -b.fixedCents | money: 'signed' }}</dd></div>
          <div><dt>{{ 'budget:savings.savings' | t: { pct: (b.savingsPct | pct) } }}</dt><dd class="num">{{ -b.savingsCents | money: 'signed' }}</dd></div>
          <div class="total"><dt>{{ 'budget:savings.spendable' | t }}</dt><dd class="num">{{ b.spendableCents | money }}</dd></div>
        </dl>
        @if (b.status !== 'ok') {
          <app-notice [tone]="b.status === 'reduced_savings' ? 'warn' : 'danger'">{{ statusText() }}</app-notice>
          @if (suggestions().length) {
            <div class="sm">
              <p class="strong">{{ 'budget:savings.suggestTitle' | t }}</p>
              <ul class="tips muted">
                @for (s of suggestions(); track s.kind) {
                  <li>{{ suggestion(s) }}</li>
                }
              </ul>
            </div>
          }
          @if (b.status === 'reduced_savings') {
            <div>
              <button appBtn type="button" size="sm" (click)="value.set(b.maxSavingsPct)">
                {{ 'budget:savings.applyMax' | t: { pct: (b.maxSavingsPct | pct) } }}
              </button>
            </div>
          }
        }
      </div>
    } @else {
      <app-notice tone="info">{{ 'budget:savings.noIncome' | t }}</app-notice>
    }
  `,
  styles: `
    .presets button { min-width: 72px; }
    .sum > div { display: flex; justify-content: space-between; gap: 12px; padding: 12px 16px; font-size: var(--fs-sm); }
    .sum > div + div { border-top: 1px solid var(--line); }
    .sum .total { border-top-color: var(--line-strong); font-size: var(--fs-md); font-weight: 700; }
    .tips { list-style: disc; padding-left: 20px; margin-top: 4px; }
  `,
})
export class SavingsEditorComponent {
  readonly value = model.required<number>()

  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly min = MIN_SAVINGS_PCT
  protected readonly max = MAX_SAVINGS_PCT
  protected readonly presets = SAVINGS_PRESETS

  protected readonly budget = computed(() => {
    const data = this.store.data()
    if (data.income_sources.length === 0) return null
    try {
      return computeBudget({ ...budgetInput(data), savingsPct: this.value() })
    } catch {
      return null
    }
  })
  protected readonly suggestions = computed(() => {
    const b = this.budget()
    return b ? usefulSuggestions(b) : []
  })
  protected readonly statusText = computed(() => {
    const b = this.budget()
    if (!b) return ''
    const f = this.i18n.format()
    return this.i18n.t(`budget:savings.status.${b.status}`, {
      requested: f.pct(b.requestedSavingsPct),
      max: f.pct(b.maxSavingsPct),
      savings: f.money(b.savingsCents),
      amount: f.money(b.shortfallCents),
    })
  })

  protected suggestion(s: Suggestion): string {
    const f = this.i18n.format()
    return s.kind === 'lower_savings'
      ? this.i18n.t('budget:savings.suggest.lower_savings', { pct: f.pct(s.pct) })
      : this.i18n.t(`budget:savings.suggest.${s.kind}`, { amount: f.money(s.cents) })
  }
}
