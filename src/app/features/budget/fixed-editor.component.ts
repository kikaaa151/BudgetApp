import { ChangeDetectionStrategy, Component, computed, inject, Injector, input, output, type OnInit } from '@angular/core'
import { monthlyFixed } from '../../../core/budget'
import type { Frequency } from '../../../core/types'
import type { FixedRow } from '../../../data/types'
import { newId } from '../../../lib/id'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { SegmentedComponent, type SegmentOption } from '../../ui/feedback.components'
import { EDITOR_KIT, emitDirty, FormModel, inputValue, type RowView } from './editor-kit'
import { DUE_DAYS, dueDateSample, MONTHS, validateAmount, validateName } from './forms'

const FREQUENCIES: readonly Frequency[] = ['monthly', 'yearly']

@Component({
  selector: 'app-fixed-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EDITOR_KIT, SegmentedComponent],
  template: `
    @let v = form.values();
    @let e = form.errors();
    <app-entry-form
      [title]="(item() ? 'budget:fixed.editTitle' : 'budget:fixed.add') | t"
      [submitLabel]="(item() ? 'actions.save' : 'budget:fixed.add') | t"
      [busy]="form.busy()"
      [failed]="form.failed()"
      [deletable]="!!item()"
      (submitted)="submit()"
      (cancelled)="done.emit()"
      (deleted)="delete()"
    >
      <app-field [label]="'budget:fixed.name' | t" [error]="e.name | verr">
        <input appControl name="name" autocomplete="off" [placeholder]="'budget:fixed.namePlaceholder' | t" [value]="v.name" (input)="form.set('name', value($event))" />
      </app-field>
      <div class="field">
        <span class="lbl" aria-hidden="true">{{ 'budget:fixed.frequency' | t }}</span>
        <app-segmented [options]="frequencies()" [value]="v.frequency" (valueChange)="form.set('frequency', $event)" [label]="'budget:fixed.frequency' | t" />
      </div>
      <app-money-field
        name="amount"
        [label]="'budget:fixed.amount.' + v.frequency | t"
        [hint]="v.frequency === 'yearly' ? ('budget:fixed.yearlyHint' | t) : null"
        [error]="e.amount | verr"
        [value]="v.amount"
        (valueChange)="form.set('amount', $event)"
      />
      <div class="due" [class.two]="v.frequency === 'yearly'">
        <app-field
          [label]="'budget:fixed.dueDay' | t"
          [hint]="+v.dueDay >= 29 ? ('budget:fixed.dueDayShortMonth' | t) : ('budget:fixed.dueDayHint.' + v.frequency | t)"
        >
          <select appControl name="dueDay" (change)="form.set('dueDay', value($event))">
            @for (d of days; track d) {
              <option [value]="d" [selected]="'' + d === v.dueDay">{{ 'budget:fixed.dayOption' | t: { day: d } }}</option>
            }
          </select>
        </app-field>
        @if (v.frequency === 'yearly') {
          <app-field [label]="'budget:fixed.dueMonth' | t">
            <select appControl name="dueMonth" (change)="form.set('dueMonth', value($event))">
              @for (m of months; track m) {
                <option [value]="m" [selected]="'' + m === v.dueMonth">{{ monthName(m) }}</option>
              }
            </select>
          </app-field>
        }
      </div>
    </app-entry-form>
  `,
  styles: `
    .due { display: grid; gap: 14px; }
    @media (min-width: 640px) { .due.two { grid-template-columns: 1fr 1fr; } }
  `,
})
export class FixedFormComponent implements OnInit {
  readonly item = input<FixedRow | null>(null)
  readonly done = output<void>()
  readonly dirtyChange = output<boolean>()

  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  private readonly injector = inject(Injector)
  protected readonly value = inputValue
  protected readonly days = DUE_DAYS
  protected readonly months = MONTHS
  protected form!: FormModel<{ name: string; amount: string; frequency: Frequency; dueDay: string; dueMonth: string }>
  protected readonly frequencies = computed<SegmentOption<Frequency>[]>(() =>
    FREQUENCIES.map((value) => ({ value, label: this.i18n.t(`common:frequency.${value}`) })),
  )
  private readonly monthFormat = computed(() => new Intl.DateTimeFormat(this.i18n.format().locale, { month: 'long', timeZone: 'UTC' }))

  ngOnInit(): void {
    const item = this.item()
    this.form = new FormModel({
      name: item?.name ?? '',
      amount: item ? this.i18n.format().amountInput(item.amountCents) : '',
      frequency: item?.frequency ?? ('monthly' as Frequency),
      dueDay: String(item?.dueDay ?? 1),
      dueMonth: String(item?.dueMonth ?? 1),
    })
    emitDirty(this.injector, this.form, this.dirtyChange)
  }

  protected monthName(m: number): string {
    return this.monthFormat().format(new Date(Date.UTC(2000, m - 1, 1)))
  }

  protected submit(): void {
    const v = this.form.values()
    const name = validateName(v.name)
    const amount = validateAmount(v.amount)
    if (!name.ok || !amount.ok) {
      this.form.errors.set({ name: name.ok ? undefined : name.error, amount: amount.ok ? undefined : amount.error })
      return
    }
    void this.form.run(async () => {
      await this.store.save('fixed_expenses', {
        id: this.item()?.id ?? newId(),
        name: name.value,
        amountCents: amount.value,
        frequency: v.frequency,
        dueDay: Number(v.dueDay),
        dueMonth: v.frequency === 'yearly' ? Number(v.dueMonth) : null,
      })
      this.done.emit()
    })
  }

  protected delete(): void {
    const item = this.item()
    if (!item) return
    void this.form.run(async () => {
      await this.store.remove('fixed_expenses', item.id)
      this.done.emit()
    })
  }
}

/** Fixed monthly / yearly payments with due day. Used in onboarding and /settings/fixed. */
@Component({
  selector: 'app-fixed-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EDITOR_KIT, FixedFormComponent],
  template: `
    <app-list-editor
      [items]="items()"
      [row]="row"
      [listLabel]="'budget:fixed.title' | t"
      [addLabel]="'budget:fixed.add' | t"
      [empty]="'budget:fixed.empty' | t"
      [footer]="footer()"
      [openAddWhenEmpty]="openAddWhenEmpty()"
      (draftChange)="draftChange.emit($event)"
    >
      <ng-template let-item let-slot="slot">
        <app-fixed-form [item]="item" (done)="slot.close()" (dirtyChange)="slot.dirty($event)" />
      </ng-template>
    </app-list-editor>
  `,
})
export class FixedEditorComponent {
  readonly openAddWhenEmpty = input(false)
  readonly draftChange = output<boolean>()

  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly items = computed(() => {
    const locale = this.i18n.format().locale
    return [...this.store.data().fixed_expenses].sort((a, b) => a.name.localeCompare(b.name, locale))
  })
  protected readonly footer = computed(() => {
    const items = this.items()
    return items.length ? { label: this.i18n.t('budget:fixed.total'), amount: this.i18n.format().money(monthlyFixed(items)) } : null
  })
  protected readonly row = (x: FixedRow): RowView => {
    const f = this.i18n.format()
    const t = (key: string, params?: Record<string, unknown>) => this.i18n.t(key, params)
    return {
      title: x.name,
      meta: [
        x.frequency === 'yearly' ? t('budget:fixed.meta.yearly', { amount: f.money(Math.ceil(x.amountCents / 12)) }) : t('common:frequency.monthly'),
        x.frequency === 'yearly' && x.dueMonth
          ? t('budget:fixed.dueYearly', { date: f.dayMonth(dueDateSample(x.dueDay, x.dueMonth)).replace(/ /g, '\u00a0') })
          : t('budget:fixed.dueMonthly', { day: x.dueDay }),
      ].join(' · '),
      amount: f.money(x.amountCents),
    }
  }
}
