import { ChangeDetectionStrategy, Component, computed, inject, Injector, input, output, type OnInit } from '@angular/core'
import { monthlyIncome } from '../../../core/budget'
import type { IncomeRow } from '../../../data/types'
import { newId } from '../../../lib/id'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { EDITOR_KIT, emitDirty, FormModel, inputValue, type RowView } from './editor-kit'
import { incomeFields, incomeType, INCOME_TYPES, validateAmount, validateName, type IncomeType } from './forms'

@Component({
  selector: 'app-income-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EDITOR_KIT],
  template: `
    @let v = form.values();
    @let e = form.errors();
    <app-entry-form
      [title]="(item() ? 'budget:income.editTitle' : 'budget:income.add') | t"
      [submitLabel]="(item() ? 'actions.save' : 'budget:income.add') | t"
      [busy]="form.busy()"
      [failed]="form.failed()"
      [deletable]="!!item()"
      (submitted)="submit()"
      (cancelled)="done.emit()"
      (deleted)="delete()"
    >
      <app-field [label]="'budget:income.name' | t" [error]="e.name | verr">
        <input appControl name="name" autocomplete="off" [placeholder]="'budget:income.namePlaceholder' | t" [value]="v.name" (input)="form.set('name', value($event))" />
      </app-field>
      <app-field [label]="'budget:income.type' | t">
        <select appControl name="type" (change)="form.set('type', $any(value($event)))">
          @for (type of types; track type) {
            <option [value]="type" [selected]="type === v.type">{{ 'budget:income.types.' + type | t }}</option>
          }
        </select>
      </app-field>
      <app-money-field
        name="amount"
        [label]="'budget:income.amount.' + v.type | t"
        [hint]="'budget:income.hint.' + v.type | t"
        [error]="e.amount | verr"
        [value]="v.amount"
        (valueChange)="form.set('amount', $event)"
      />
    </app-entry-form>
  `,
})
export class IncomeFormComponent implements OnInit {
  readonly item = input<IncomeRow | null>(null)
  readonly done = output<void>()
  readonly dirtyChange = output<boolean>()

  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  private readonly injector = inject(Injector)
  protected readonly types = INCOME_TYPES
  protected readonly value = inputValue
  protected form!: FormModel<{ name: string; amount: string; type: IncomeType }>

  ngOnInit(): void {
    const item = this.item()
    this.form = new FormModel({
      name: item?.name ?? '',
      amount: item ? this.i18n.format().amountInput(item.amountCents) : '',
      type: item ? incomeType(item) : ('regular' as IncomeType),
    })
    emitDirty(this.injector, this.form, this.dirtyChange)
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
      await this.store.save('income_sources', { id: this.item()?.id ?? newId(), name: name.value, amountCents: amount.value, ...incomeFields(v.type) })
      this.done.emit()
    })
  }

  protected delete(): void {
    const item = this.item()
    if (!item) return
    void this.form.run(async () => {
      await this.store.remove('income_sources', item.id)
      this.done.emit()
    })
  }
}

/** Income sources list with inline add / edit. Used in onboarding and /settings/income. */
@Component({
  selector: 'app-income-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EDITOR_KIT, IncomeFormComponent],
  template: `
    <app-list-editor
      [items]="items()"
      [row]="row"
      [listLabel]="'budget:income.title' | t"
      [addLabel]="'budget:income.add' | t"
      [empty]="'budget:income.empty' | t"
      [footer]="footer()"
      [openAddWhenEmpty]="openAddWhenEmpty()"
      (draftChange)="draftChange.emit($event)"
    >
      <ng-template let-item let-slot="slot">
        <app-income-form [item]="item" (done)="slot.close()" (dirtyChange)="slot.dirty($event)" />
      </ng-template>
    </app-list-editor>
  `,
})
export class IncomeEditorComponent {
  readonly openAddWhenEmpty = input(false)
  readonly draftChange = output<boolean>()

  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly items = computed(() => {
    const locale = this.i18n.format().locale
    return [...this.store.data().income_sources].sort((a, b) => a.name.localeCompare(b.name, locale))
  })
  protected readonly footer = computed(() => {
    const items = this.items()
    return items.length ? { label: this.i18n.t('budget:income.total'), amount: this.i18n.format().money(monthlyIncome(items)) } : null
  })
  protected readonly row = (i: IncomeRow): RowView => {
    const f = this.i18n.format()
    const type = incomeType(i)
    return {
      title: i.name,
      meta: type === 'yearly' ? this.i18n.t('budget:income.meta.yearly', { amount: f.money(Math.floor(i.amountCents / 12)) }) : this.i18n.t(`budget:income.meta.${type}`),
      amount: f.money(i.amountCents),
    }
  }
}
