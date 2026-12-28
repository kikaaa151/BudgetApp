import { ChangeDetectionStrategy, Component, computed, inject, Injector, input, output, signal, type OnInit } from '@angular/core'
import { RESERVE_MONTH_OPTIONS, reserveTargetCents, type ReserveMonths } from '../../../core/savings'
import type { GoalRow } from '../../../data/types'
import { newId } from '../../../lib/id'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { ChoiceListComponent, EDITOR_KIT, emitDirty, FormModel, inputValue, type ChoiceOption, type RowView } from './editor-kit'
import { validateAmount, validateName, validateSaved, validateTargetDate } from './forms'

type ReserveChoice = `${ReserveMonths}` | 'custom'

@Component({
  selector: 'app-goal-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EDITOR_KIT],
  template: `
    @let v = form.values();
    @let e = form.errors();
    <app-entry-form
      [title]="(item() ? 'budget:goals.goal.editTitle' : 'budget:goals.goal.add') | t"
      [submitLabel]="(item() ? 'actions.save' : 'budget:goals.goal.add') | t"
      [busy]="form.busy()"
      [failed]="form.failed()"
      [deletable]="!!item()"
      (submitted)="submit()"
      (cancelled)="done.emit()"
      (deleted)="delete()"
    >
      <app-field [label]="'budget:goals.goal.name' | t" [error]="e.name | verr">
        <input appControl name="name" autocomplete="off" [placeholder]="'budget:goals.goal.namePlaceholder' | t" [value]="v.name" (input)="form.set('name', value($event))" />
      </app-field>
      <app-money-field name="target" [label]="'budget:goals.goal.target' | t" [error]="e.target | verr" [value]="v.target" (valueChange)="form.set('target', $event)" />
      <app-field [label]="'budget:goals.goal.date' | t" [hint]="'budget:goals.goal.dateHint' | t" [error]="e.date | verr">
        <input appControl type="date" name="date" [min]="store.today()" [value]="v.date" (input)="form.set('date', value($event))" />
      </app-field>
      <app-money-field
        name="saved"
        [label]="'budget:goals.saved' | t"
        [hint]="'budget:goals.savedHint' | t"
        [error]="e.saved | verr"
        [value]="v.saved"
        (valueChange)="form.set('saved', $event)"
      />
    </app-entry-form>
  `,
})
export class GoalFormComponent implements OnInit {
  readonly item = input<GoalRow | null>(null)
  readonly done = output<void>()
  readonly dirtyChange = output<boolean>()

  protected readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  private readonly injector = inject(Injector)
  protected readonly value = inputValue
  protected form!: FormModel<{ name: string; target: string; date: string; saved: string }>

  ngOnInit(): void {
    const item = this.item()
    const f = this.i18n.format()
    this.form = new FormModel({
      name: item?.name ?? '',
      target: item ? f.amountInput(item.targetCents) : '',
      date: item?.targetDate ?? '',
      saved: item?.savedCents ? f.amountInput(item.savedCents) : '',
    })
    emitDirty(this.injector, this.form, this.dirtyChange)
  }

  protected submit(): void {
    const v = this.form.values()
    const name = validateName(v.name)
    const target = validateAmount(v.target)
    const date = validateTargetDate(v.date, this.store.today())
    const saved = validateSaved(v.saved, target.ok ? target.value : null)
    if (!name.ok || !target.ok || !date.ok || !saved.ok) {
      this.form.errors.set({
        name: name.ok ? undefined : name.error,
        target: target.ok ? undefined : target.error,
        date: date.ok ? undefined : date.error,
        saved: saved.ok ? undefined : saved.error,
      })
      return
    }
    void this.form.run(async () => {
      await this.store.save('goals', {
        id: this.item()?.id ?? newId(),
        kind: 'goal',
        name: name.value,
        targetCents: target.value,
        savedCents: saved.value,
        targetDate: date.value,
        reserveMonths: null,
      })
      this.done.emit()
    })
  }

  protected delete(): void {
    const item = this.item()
    if (!item) return
    void this.form.run(async () => {
      await this.store.remove('goals', item.id)
      this.done.emit()
    })
  }
}

@Component({
  selector: 'app-reserve-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EDITOR_KIT, ChoiceListComponent],
  template: `
    @let v = form.values();
    @let e = form.errors();
    <app-entry-form
      [title]="(item() ? 'budget:goals.reserve.editTitle' : 'budget:goals.reserve.add') | t"
      [submitLabel]="(item() ? 'actions.save' : 'budget:goals.reserve.add') | t"
      [busy]="form.busy()"
      [failed]="form.failed()"
      [deletable]="!!item()"
      (submitted)="submit()"
      (cancelled)="done.emit()"
      (deleted)="delete()"
    >
      <div class="field">
        <span class="lbl" aria-hidden="true">{{ 'budget:goals.reserve.size' | t }}</span>
        <app-choice-list [label]="'budget:goals.reserve.size' | t" [options]="options()" [value]="v.size" (valueChange)="form.set('size', $event)" />
        <p class="sm muted">{{ 'budget:goals.reserve.essentialHint' | t: { amount: essentialText() } }}</p>
      </div>
      @if (v.size === 'custom') {
        <app-money-field name="target" [label]="'budget:goals.reserve.target' | t" [error]="e.target | verr" [value]="v.target" (valueChange)="form.set('target', $event)" />
      }
      <app-money-field
        name="saved"
        [label]="'budget:goals.saved' | t"
        [hint]="(prefill ? 'budget:goals.prefilled' : 'budget:goals.savedHint') | t"
        [error]="e.saved | verr"
        [value]="v.saved"
        (valueChange)="form.set('saved', $event)"
      />
    </app-entry-form>
  `,
})
export class ReserveFormComponent implements OnInit {
  readonly item = input<GoalRow | null>(null)
  readonly savedDefaultCents = input(0)
  readonly done = output<void>()
  readonly dirtyChange = output<boolean>()

  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  private readonly injector = inject(Injector)
  protected form!: FormModel<{ size: ReserveChoice; target: string; saved: string }>
  protected prefill = false
  private readonly essential = computed(() => this.store.dashboard().essentialMonthlyCents)
  protected readonly essentialText = computed(() => this.i18n.format().money(this.essential()))
  protected readonly options = computed<ChoiceOption<ReserveChoice>[]>(() => {
    const f = this.i18n.format()
    const recommended = this.store.dashboard().recommendedReserveMonths
    return [
      ...RESERVE_MONTH_OPTIONS.map((m) => ({
        value: `${m}` as ReserveChoice,
        label: this.i18n.t('budget:goals.reserve.months', { count: m }),
        note: m === recommended ? this.i18n.t('budget:goals.reserve.recommended') : null,
        amount: f.money(reserveTargetCents(this.essential(), m)),
      })),
      { value: 'custom' as ReserveChoice, label: this.i18n.t('budget:goals.reserve.custom') },
    ]
  })

  ngOnInit(): void {
    const item = this.item()
    const f = this.i18n.format()
    const savedDefault = this.savedDefaultCents()
    this.prefill = !item?.savedCents && savedDefault > 0
    const recommended = this.store.dashboard().recommendedReserveMonths
    this.form = new FormModel({
      size: (item ? (item.reserveMonths ? `${item.reserveMonths}` : 'custom') : `${recommended}`) as ReserveChoice,
      target: item && !item.reserveMonths ? f.amountInput(item.targetCents) : '',
      saved: item?.savedCents ? f.amountInput(item.savedCents) : this.prefill ? f.amountInput(savedDefault) : '',
    })
    emitDirty(this.injector, this.form, this.dirtyChange)
  }

  protected submit(): void {
    const v = this.form.values()
    const months = v.size === 'custom' ? null : (Number(v.size) as ReserveMonths)
    const target = months ? ({ ok: true, value: reserveTargetCents(this.essential(), months) } as const) : validateAmount(v.target)
    const saved = validateSaved(v.saved, !months && target.ok ? target.value : null)
    if (!target.ok || !saved.ok) {
      this.form.errors.set({ target: target.ok ? undefined : target.error, saved: saved.ok ? undefined : saved.error })
      return
    }
    void this.form.run(async () => {
      await this.store.save('goals', {
        id: this.item()?.id ?? newId(),
        kind: 'reserve',
        name: this.item()?.name ?? this.i18n.t('budget:goals.reserveName'),
        targetCents: target.value,
        savedCents: saved.value,
        targetDate: null,
        reserveMonths: months,
      })
      this.done.emit()
    })
  }

  protected delete(): void {
    const item = this.item()
    if (!item) return
    void this.form.run(async () => {
      await this.store.remove('goals', item.id)
      this.done.emit()
    })
  }
}

/**
 * Emergency reserve (one) and savings goals. `level` picks h2 (onboarding) or h3 (settings) section headings;
 * `reserveSavedDefaultCents` prefills "already saved" of a new reserve (e.g. the savings account balance).
 */
@Component({
  selector: 'app-goals-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EDITOR_KIT, GoalFormComponent, ReserveFormComponent],
  host: { style: 'display:grid; gap:28px' },
  template: `
    <section>
      <div class="h" role="heading" [attr.aria-level]="level()">{{ 'budget:goals.reserve.title' | t }}</div>
      <app-list-editor
        [items]="reserves()"
        [row]="reserveRow"
        [listLabel]="'budget:goals.reserve.title' | t"
        [addLabel]="'budget:goals.reserve.add' | t"
        [canAdd]="reserves().length === 0"
        (draftChange)="reserveDraft.set($event); emit()"
      >
        <ng-template let-item let-slot="slot">
          <app-reserve-form [item]="item" [savedDefaultCents]="reserveSavedDefaultCents()" (done)="slot.close()" (dirtyChange)="slot.dirty($event)" />
        </ng-template>
      </app-list-editor>
    </section>
    <section>
      <div class="h" role="heading" [attr.aria-level]="level()">{{ 'budget:goals.goal.title' | t }}</div>
      <app-list-editor
        [items]="goals()"
        [row]="goalRow"
        [listLabel]="'budget:goals.goal.title' | t"
        [addLabel]="'budget:goals.goal.add' | t"
        (draftChange)="goalsDraft.set($event); emit()"
      >
        <ng-template let-item let-slot="slot">
          <app-goal-form [item]="item" (done)="slot.close()" (dirtyChange)="slot.dirty($event)" />
        </ng-template>
      </app-list-editor>
    </section>
  `,
  styles: `
    .h { font-weight: 600; margin: 0 4px 10px; }
  `,
})
export class GoalsEditorComponent {
  readonly level = input<2 | 3>(3)
  readonly reserveSavedDefaultCents = input(0)
  readonly draftChange = output<boolean>()

  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly reserveDraft = signal(false)
  protected readonly goalsDraft = signal(false)
  protected readonly reserves = computed(() => this.store.dashboard().goals.filter((g) => g.kind === 'reserve'))
  protected readonly goals = computed(() => {
    const locale = this.i18n.format().locale
    return this.store
      .dashboard()
      .goals.filter((g) => g.kind === 'goal')
      .sort((a, b) => (a.targetDate ?? '9999').localeCompare(b.targetDate ?? '9999') || a.name.localeCompare(b.name, locale))
  })

  protected emit(): void {
    this.draftChange.emit(this.reserveDraft() || this.goalsDraft())
  }

  private savedText(g: GoalRow): string {
    const f = this.i18n.format()
    return this.i18n.t('budget:goals.savedOf', { saved: f.money(g.savedCents), target: f.money(g.targetCents) })
  }

  protected readonly reserveRow = (g: GoalRow): RowView => ({
    title: g.reserveMonths ? this.i18n.t('budget:goals.reserve.monthsMeta', { count: g.reserveMonths }) : this.i18n.t('budget:goals.reserve.custom'),
    meta: this.savedText(g),
    amount: this.i18n.format().money(g.targetCents),
  })

  protected readonly goalRow = (g: GoalRow): RowView => ({
    title: g.name,
    meta: g.targetDate ? `${this.savedText(g)} · ${this.i18n.t('budget:goals.until', { date: this.i18n.format().date(g.targetDate) })}` : this.savedText(g),
    amount: this.i18n.format().money(g.targetCents),
  })
}
