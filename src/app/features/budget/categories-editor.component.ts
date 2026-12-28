import { ChangeDetectionStrategy, Component, computed, inject, Injector, input, output, type OnInit } from '@angular/core'
import { computeBudget } from '../../../core/budget'
import { DEFAULT_CATEGORY_KEYS, type Priority } from '../../../core/types'
import { budgetInput } from '../../../data/selectors'
import type { CategoryRow } from '../../../data/types'
import { categoryLabel } from '../../../lib/categories'
import { newId } from '../../../lib/id'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { NoticeComponent, SegmentedComponent, type SegmentOption } from '../../ui/feedback.components'
import { EDITOR_KIT, emitDirty, FormModel, inputValue, type RowView } from './editor-kit'
import { categoryUsage, CUSTOM_BASE_SHARE, validateAmount, validateName } from './forms'

const PRIORITIES: readonly Priority[] = ['low', 'medium', 'high']

@Component({
  selector: 'app-category-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EDITOR_KIT, SegmentedComponent, NoticeComponent],
  template: `
    @let v = form.values();
    @let e = form.errors();
    <app-entry-form
      [title]="title()"
      [submitLabel]="(item() ? 'actions.save' : 'budget:categories.add') | t"
      [busy]="form.busy()"
      [failed]="form.failed()"
      [deletable]="!!item() && !isDefault()"
      [deleteDisabled]="inUse()"
      (submitted)="submit()"
      (cancelled)="done.emit()"
      (deleted)="delete()"
    >
      @if (!isDefault()) {
        <app-field [label]="'budget:categories.name' | t" [error]="e.name | verr">
          <input appControl name="name" autocomplete="off" [placeholder]="'budget:categories.namePlaceholder' | t" [value]="v.name" (input)="form.set('name', value($event))" />
        </app-field>
      }
      <div class="field">
        <span class="lbl" aria-hidden="true">{{ 'budget:categories.priority' | t }}</span>
        <app-segmented [options]="priorities()" [value]="v.priority" (valueChange)="form.set('priority', $event)" [label]="'budget:categories.priority' | t" />
      </div>
      <app-money-field
        name="min"
        [label]="'budget:categories.min' | t"
        [hint]="'budget:categories.minHint' | t"
        [error]="e.min | verr"
        [value]="v.min"
        (valueChange)="form.set('min', $event)"
      />
      @if (inUse()) {
        <app-notice tone="info">{{ 'budget:categories.inUse' | t: { uses: uses() } }}</app-notice>
      }
    </app-entry-form>
  `,
})
export class CategoryFormComponent implements OnInit {
  readonly item = input<CategoryRow | null>(null)
  readonly done = output<void>()
  readonly dirtyChange = output<boolean>()

  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  private readonly injector = inject(Injector)
  protected readonly value = inputValue
  protected form!: FormModel<{ name: string; priority: Priority; min: string }>
  protected readonly isDefault = computed(() => Boolean(this.item()?.key))
  protected readonly priorities = computed<SegmentOption<Priority>[]>(() =>
    PRIORITIES.map((value) => ({ value, label: this.i18n.t(`common:priority.${value}`) })),
  )
  protected readonly title = computed(() => {
    const item = this.item()
    return item ? categoryLabel(item, (k) => this.i18n.t(`common:${k}`)) : this.i18n.t('budget:categories.add')
  })
  private readonly usage = computed(() => {
    const item = this.item()
    const data = this.store.data()
    return item ? categoryUsage(item, data.expenses, data.recurring_payments) : null
  })
  protected readonly inUse = computed(() => Boolean(this.usage() && !this.isDefault() && !this.usage()!.canDelete))
  protected readonly uses = computed(() => {
    const usage = this.usage()
    if (!usage) return ''
    return [
      usage.expenses ? this.i18n.t('budget:categories.expenseCount', { count: usage.expenses }) : null,
      usage.recurring ? this.i18n.t('budget:categories.recurringCount', { count: usage.recurring }) : null,
    ]
      .filter(Boolean)
      .join(this.i18n.t('budget:categories.and'))
  })

  ngOnInit(): void {
    const item = this.item()
    this.form = new FormModel({
      name: item?.name ?? '',
      priority: item?.priority ?? ('medium' as Priority),
      min: item?.minCents ? this.i18n.format().amountInput(item.minCents) : '',
    })
    emitDirty(this.injector, this.form, this.dirtyChange)
  }

  protected submit(): void {
    const item = this.item()
    const v = this.form.values()
    const name = item?.key ? ({ ok: true, value: item.name } as const) : validateName(v.name)
    const min = validateAmount(v.min, { allowZero: true })
    if (!name.ok || !min.ok) {
      this.form.errors.set({ name: name.ok ? undefined : name.error, min: min.ok ? undefined : min.error })
      return
    }
    void this.form.run(async () => {
      await this.store.save('categories', {
        id: item?.id ?? newId(),
        ...(item?.key ? { key: item.key } : {}),
        name: name.value,
        priority: v.priority,
        minCents: min.value,
        baseShare: item?.baseShare ?? CUSTOM_BASE_SHARE,
      })
      this.done.emit()
    })
  }

  protected delete(): void {
    const item = this.item()
    if (!item) return
    void this.form.run(async () => {
      await this.store.remove('categories', item.id)
      this.done.emit()
    })
  }
}

const order = (c: CategoryRow) => (c.key ? DEFAULT_CATEGORY_KEYS.indexOf(c.key) : DEFAULT_CATEGORY_KEYS.length)

/** Categories with priority, minimum and the resulting monthly limit. Used in onboarding and /settings/categories. */
@Component({
  selector: 'app-categories-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EDITOR_KIT, CategoryFormComponent],
  template: `
    <app-list-editor
      [items]="items()"
      [row]="row"
      [listLabel]="'budget:categories.title' | t"
      [addLabel]="'budget:categories.add' | t"
      [empty]="'budget:categories.empty' | t"
      [header]="header()"
      (draftChange)="draftChange.emit($event)"
    >
      <ng-template let-item let-slot="slot">
        <app-category-form [item]="item" (done)="slot.close()" (dirtyChange)="slot.dirty($event)" />
      </ng-template>
    </app-list-editor>
  `,
})
export class CategoriesEditorComponent {
  readonly draftChange = output<boolean>()

  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  private readonly label = (c: CategoryRow) => categoryLabel(c, (k) => this.i18n.t(`common:${k}`))
  protected readonly items = computed(() => {
    const locale = this.i18n.format().locale
    return [...this.store.data().categories].sort((a, b) => order(a) - order(b) || this.label(a).localeCompare(this.label(b), locale))
  })
  protected readonly header = computed(() => ({ name: this.i18n.t('budget:categories.headerName'), amount: this.i18n.t('budget:categories.headerLimit') }))
  private readonly limits = computed(() => {
    try {
      return new Map(computeBudget(budgetInput(this.store.data())).allocations.map((a) => [a.categoryId, a.limitCents]))
    } catch {
      return new Map<string, number>()
    }
  })
  protected readonly row = (c: CategoryRow): RowView => {
    const f = this.i18n.format()
    return {
      title: this.label(c),
      meta: [
        this.i18n.t('budget:categories.priorityMeta', { priority: this.i18n.t(`common:priority.${c.priority}`) }),
        c.minCents ? this.i18n.t('budget:categories.minMeta', { amount: f.money(c.minCents) }) : null,
      ]
        .filter(Boolean)
        .join(' · '),
      amount: f.money(this.limits().get(c.id) ?? 0),
    }
  }
}
