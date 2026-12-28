import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { RouterLink } from '@angular/router'
import { sum } from '../../../core/money'
import { addDays, diffDays, periodFor, type IsoDate, type Period } from '../../../core/period'
import type { ExpenseRow } from '../../../data/types'
import { DataStore } from '../../services/data-store'
import { ExpenseSheetService } from '../../services/expense-sheet.service'
import { I18n } from '../../services/i18n.service'
import {
  BigAmountComponent,
  ButtonComponent,
  categoryIcon,
  EmptyStateComponent,
  ErrorStateComponent,
  IconComponent,
  LoadingStateComponent,
  MoneyPipe,
  PageHeaderComponent,
  SegmentedComponent,
  StaggerDirective,
  TPipe,
  type IconName,
  type SegmentOption,
} from '../../ui'
import { injectCategoryOptions } from './expense-tools'
import { filterExpenses, groupByDate, shiftPeriod } from './expenseHelpers'

type Segment = 'current' | 'previous' | 'year' | 'older'

interface Row {
  expense: ExpenseRow
  title: string
  meta: string
  icon: IconName
}

const yearPeriod = (year: number): Period => {
  const start = `${year}-01-01`
  const end = `${year}-12-31`
  return { start, end, days: diffDays(start, end) + 1 }
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    PageHeaderComponent,
    SegmentedComponent,
    BigAmountComponent,
    ButtonComponent,
    IconComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingStateComponent,
    StaggerDirective,
    TPipe,
    MoneyPipe,
  ],
  template: `
    <div>
      <app-page-header [title]="'expenses:title' | t" />
      @switch (store.status()) {
        @case ('loading') {
          <app-loading />
        }
        @case ('error') {
          <app-error-state (retry)="store.reload()" />
        }
        @default {
          <div appStagger class="xp">
            <section class="card hero split" aria-labelledby="xp-period">
              <div class="min-w-0">
                <div class="per">
                  <button type="button" class="round press" [attr.aria-label]="prevLabel()" (click)="shift(-1)">
                    <app-icon name="chevron-left" />
                  </button>
                  <p class="label num" id="xp-period" aria-live="polite">{{ periodLabel() }}</p>
                  <button type="button" class="round press" [attr.aria-label]="nextLabel()" [disabled]="!canGoNext()" (click)="shift(1)">
                    <app-icon name="chevron-right" />
                  </button>
                </div>
                <app-big-amount [cents]="total()" />
                <p class="muted sm">
                  <span class="sr-only">{{ 'expenses:period.spent' | t }}.</span>
                  {{ 'expenses:period.count' | t: { count: inPeriod().length } }}
                  @if (perDay() !== null) {
                    · {{ 'expenses:period.perDay' | t: { amount: perDay()! | money } }}
                  }
                </p>
              </div>
              <button appBtn type="button" variant="primary" icon="plus" class="desk-only" (click)="sheet.open()">
                {{ 'actions.addExpense' | t }}
              </button>
            </section>

            <div class="filters">
              <app-segmented [options]="segments()" [value]="segment()" (valueChange)="select($event)" [label]="'expenses:segment.label' | t" />
              <div role="search" class="filters" [attr.aria-label]="'expenses:filters.label' | t">
                <label class="search">
                  <app-icon name="search" class="muted" />
                  <span class="sr-only">{{ 'expenses:filters.search' | t }}</span>
                  <input
                    type="search"
                    name="q"
                    autocomplete="off"
                    [placeholder]="'expenses:filters.searchPlaceholder' | t"
                    [value]="query()"
                    (input)="query.set($any($event.target).value)"
                  />
                </label>
                <div class="cats scroller" role="group" [attr.aria-label]="'expenses:filters.category' | t">
                  <button type="button" class="press" [attr.aria-pressed]="categoryId() === ''" (click)="categoryId.set('')">
                    {{ 'expenses:filters.allCategories' | t }}
                  </button>
                  @for (o of categoryOptions(); track o.value) {
                    <button type="button" class="press" [attr.aria-pressed]="categoryId() === o.value" (click)="categoryId.set(o.value)">
                      {{ o.label }}
                    </button>
                  }
                </div>
              </div>
              @if (isFiltered() && filtered().length > 0) {
                <div class="summary sm">
                  <p class="num">{{ 'expenses:period.filtered' | t: { amount: filteredTotal() | money, count: filtered().length } }}</p>
                  <button type="button" class="link" (click)="clearFilters()">{{ 'expenses:filters.clear' | t }}</button>
                </div>
              }
            </div>

            <nav class="links" [attr.aria-label]="'expenses:title' | t">
              <a class="chip press" routerLink="/expenses/recurring"><app-icon name="repeat" />{{ 'expenses:links.recurring' | t }}</a>
              <a class="chip press" routerLink="/expenses/import"><app-icon name="upload" />{{ 'expenses:links.import' | t }}</a>
            </nav>

            @if (inPeriod().length === 0) {
              <app-empty class="card" [title]="'expenses:empty.title' | t" [body]="'expenses:empty.hint' | t" />
            } @else if (filtered().length === 0) {
              <app-empty class="card" [title]="'expenses:filteredEmpty.title' | t" [body]="'expenses:filteredEmpty.hint' | t">
                <div><button appBtn type="button" (click)="clearFilters()">{{ 'expenses:filters.clear' | t }}</button></div>
              </app-empty>
            } @else {
              <ul class="groups" [attr.aria-label]="'expenses:list.label' | t">
                @for (g of groups(); track g.date; let i = $index) {
                  <li class="grp" [style.--i]="i < 6 ? i + 4 : 10" [style.contain-intrinsic-size]="'auto ' + (44 + g.rows.length * 65) + 'px'">
                    <h2 class="day">
                      <span class="first-up">{{ g.label }}</span>
                      <span class="num">
                        <span class="sr-only">{{ 'expenses:list.dayTotal' | t: { amount: g.totalCents | money } }}</span>
                        <span aria-hidden="true">{{ g.totalCents | money }}</span>
                      </span>
                    </h2>
                    <ul class="inner">
                      @for (r of g.rows; track r.expense.id) {
                        <li>
                          <button type="button" class="li" (click)="sheet.open(r.expense)">
                            <span class="ico"><app-icon [name]="r.icon" /></span>
                            <span class="t">
                              <b [title]="r.expense.description">{{ r.title }}</b>
                              <span>{{ r.meta }}</span>
                            </span>
                            <span class="num amt">{{ r.expense.amountCents | money }}</span>
                          </button>
                        </li>
                      }
                    </ul>
                  </li>
                }
              </ul>
            }
          </div>
        }
      }
    </div>
  `,
  styles: `
    .xp {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
    }
    .per {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-left: -6px;
    }
    .per .label {
      min-width: 0;
      text-align: center;
    }
    .per .round {
      background: none;
      border-color: transparent;
    }
    .per .round:disabled {
      opacity: 0.35;
      cursor: default;
    }
    .filters {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
    }
    .scroller {
      flex-wrap: nowrap;
      overflow-x: auto;
      padding: 2px 2px 6px;
      margin: -2px;
      scrollbar-width: thin;
    }
    .summary {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0 12px;
      padding: 0 8px;
    }
    .links {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .links .chip {
      min-height: 44px;
      padding: 0 16px;
      font-weight: 600;
      transition: background-color var(--t-fast);
    }
    .links .chip:hover {
      background: var(--surface);
    }
    .groups {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      list-style: none;
      padding: 0;
    }
    .grp {
      content-visibility: auto;
    }
    .day {
      font-weight: 500;
    }
    .first-up::first-letter {
      text-transform: uppercase;
    }
    .inner {
      list-style: none;
      padding: 0;
    }
    .inner > li + li {
      border-top: 1px solid var(--line);
    }
    .li .amt {
      flex: none;
    }
  `,
})
export default class ExpensesPage {
  protected readonly store = inject(DataStore)
  protected readonly sheet = inject(ExpenseSheetService)
  private readonly i18n = inject(I18n)
  protected readonly categoryOptions = injectCategoryOptions()

  private readonly mode = signal<'period' | 'year'>('period')
  private readonly offset = signal(0)
  protected readonly query = signal('')
  protected readonly categoryId = signal('')

  private readonly today = this.store.today
  private readonly payday = computed(() => this.store.data().profile?.payday ?? 1)
  protected readonly period = computed<Period>(() => {
    const today = this.today()
    if (this.mode() === 'year') return yearPeriod(Number(today.slice(0, 4)) + this.offset())
    return shiftPeriod(periodFor(today, this.payday()), this.payday(), this.offset())
  })
  private readonly latest = computed(() => this.store.data().expenses.reduce((max, e) => (e.spentOn > max ? e.spentOn : max), this.today()))
  protected readonly canGoNext = computed(() => this.period().end < this.latest())

  protected readonly segment = computed<Segment>(() =>
    this.mode() === 'year' ? 'year' : this.offset() === 0 ? 'current' : this.offset() === -1 ? 'previous' : 'older',
  )
  protected readonly segments = computed<SegmentOption<Segment>[]>(() => {
    const keys: Segment[] = ['current', 'previous', 'year']
    if (this.segment() === 'older') keys.splice(2, 0, 'older')
    return keys.map((value) => ({ value, label: this.i18n.t(`expenses:segment.${value}`) }))
  })

  protected readonly periodLabel = computed(() => {
    const p = this.period()
    if (this.mode() === 'year') return this.i18n.t('expenses:period.yearLabel', { year: p.start.slice(0, 4) })
    const f = this.i18n.format()
    const year = this.today().slice(0, 4)
    const sameYear = p.start.startsWith(year) || p.end.startsWith(year)
    const range = this.i18n.t('expenses:period.range', {
      from: sameYear ? f.dayMonth(p.start) : f.date(p.start),
      to: sameYear ? f.dayMonth(p.end) : f.date(p.end),
    })
    return this.i18n.t('expenses:period.label', { range })
  })
  protected readonly prevLabel = computed(() => this.i18n.t(this.mode() === 'year' ? 'expenses:period.previousYear' : 'expenses:period.previous'))
  protected readonly nextLabel = computed(() => this.i18n.t(this.mode() === 'year' ? 'expenses:period.nextYear' : 'expenses:period.next'))

  protected readonly inPeriod = computed(() => filterExpenses(this.store.data().expenses, { period: this.period(), categoryId: '', query: '' }))
  protected readonly filtered = computed(() =>
    filterExpenses(this.inPeriod(), { period: this.period(), categoryId: this.categoryId(), query: this.query() }),
  )
  protected readonly total = computed(() => sum(this.inPeriod().map((e) => e.amountCents)))
  protected readonly filteredTotal = computed(() => sum(this.filtered().map((e) => e.amountCents)))
  protected readonly isFiltered = computed(() => Boolean(this.categoryId() || this.query().trim()))
  /** Average per day over the days of the period that already passed. */
  protected readonly perDay = computed(() => {
    const p = this.period()
    const today = this.today()
    if (!this.inPeriod().length) return null
    const days = today < p.start ? p.days : diffDays(p.start, today > p.end ? p.end : today) + 1
    return Math.round(this.total() / Math.max(1, days))
  })

  protected readonly groups = computed(() => {
    const categories = new Map(this.store.data().categories.map((c) => [c.id, c]))
    const f = this.i18n.format()
    const weekday = new Intl.DateTimeFormat(f.locale, { weekday: 'long', timeZone: 'UTC' })
    const today = this.today()
    const yesterday = addDays(today, -1)
    const fromRecurring = this.i18n.t('expenses:list.fromRecurring')
    const fromImport = this.i18n.t('expenses:list.fromImport')
    const dayLabel = (date: IsoDate) =>
      date === today
        ? this.i18n.t('expenses:list.today')
        : date === yesterday
          ? this.i18n.t('expenses:list.yesterday')
          : `${weekday.format(new Date(`${date}T00:00:00Z`))} ${f.dayMonth(date)}`
    return groupByDate(this.filtered()).map((g) => ({
      date: g.date,
      totalCents: g.totalCents,
      label: dayLabel(g.date),
      rows: g.items.map((e): Row => {
        const category = this.i18n.categoryName(this.store.data().categories, e.categoryId)
        const source = e.source === 'recurring' ? fromRecurring : e.source === 'import' ? fromImport : null
        return {
          expense: e,
          title: e.description || category,
          meta: source ? `${category} · ${source}` : category,
          icon: categoryIcon(categories.get(e.categoryId)?.key),
        }
      }),
    }))
  })

  protected shift(delta: number): void {
    this.offset.update((o) => o + delta)
  }

  protected select(segment: Segment): void {
    if (segment === 'older') return
    this.mode.set(segment === 'year' ? 'year' : 'period')
    this.offset.set(segment === 'previous' ? -1 : 0)
  }

  protected clearFilters(): void {
    this.query.set('')
    this.categoryId.set('')
  }
}
