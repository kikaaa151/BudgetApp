import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core'
import type { Dashboard } from '../../../data/selectors'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import { EmptyStateComponent, ProgressBarComponent } from '../../ui/feedback.components'
import { IconComponent } from '../../ui/icon.component'
import { categoryIcon } from '../../ui/icons'
import { SectionHeaderComponent } from '../../ui/layout.components'
import { MoneyPipe, PctPipe, TPipe } from '../../ui/pipes'

const MOBILE_EXTRA = 3

@Component({
  selector: 'app-dash-categories',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SectionHeaderComponent, ProgressBarComponent, EmptyStateComponent, IconComponent, TPipe, MoneyPipe, PctPipe],
  host: { style: 'display:block' },
  template: `
    <section aria-labelledby="dash-categories">
      <app-section-header
        headingId="dash-categories"
        [title]="'dashboard:categories.title' | t"
        link="/settings/categories"
        [linkLabel]="'dashboard:categories.edit' | t"
      />
      <div class="inner" id="dashboard-categories">
        @for (c of rows(); track c.categoryId) {
          <div class="row" [class.m-hide]="!showAll() && !c.visible">
            <div class="row-h">
              <span class="ico"><app-icon [name]="c.icon" /></span>
              <span class="name">{{ c.name }}</span>
              <span class="num amt">{{ c.spentCents | money }}</span>
            </div>
            <app-progress
              [value]="c.usedPct / 100"
              [tone]="c.tone"
              [label]="'dashboard:categories.progress' | t: { name: c.name, pct: (c.usedPct | pct) }"
            />
            <div class="row-f">
              <span class="meta">
                <span class="num">{{ 'dashboard:categories.of' | t: { limit: (c.adjustedLimitCents | money) } }}</span>
                @if (c.alert !== 'exceeded') {
                  <span class="num">{{ 'dashboard:categories.remaining' | t: { amount: (c.remainingCents | money) } }}</span>
                }
                @if (c.note) {
                  <span class="num" [class.tone-warn]="c.note.tone === 'warn'" [class.tone-danger]="c.note.tone === 'danger'">{{ c.note.text }}</span>
                }
              </span>
              <span class="pct num">{{ c.usedPct | pct }}</span>
            </div>
          </div>
        } @empty {
          <app-empty [title]="'dashboard:categories.empty' | t" />
        }
      </div>
      @if (hiddenCount() > 0) {
        <button
          type="button"
          class="link lg:hidden mx-1"
          aria-controls="dashboard-categories"
          [attr.aria-expanded]="showAll()"
          (click)="showAll.set(!showAll())"
        >
          {{ showAll() ? ('actions.showLess' | t) : ('actions.showMore' | t: { count: hiddenCount() }) }}
        </button>
      }
    </section>
  `,
})
export class DashCategoriesComponent {
  readonly d = input.required<Dashboard>()
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly showAll = signal(false)

  protected readonly rows = computed(() => {
    const d = this.d()
    const categories = this.store.data().categories
    const name = (id: string) => this.i18n.categoryName(categories, id)
    const f = this.i18n.format()
    const t = (key: string, params?: Record<string, unknown>) => this.i18n.t(`dashboard:categories.${key}`, params)
    const rows = d.categoriesByUsage.map((c) => {
      const from = d.pace.transfers.filter((tr) => tr.toCategoryId === c.categoryId).map((tr) => name(tr.fromCategoryId))
      const to = d.pace.transfers.filter((tr) => tr.fromCategoryId === c.categoryId).map((tr) => name(tr.toCategoryId))
      const note: { tone: 'warn' | 'danger' | null; text: string } | null =
        c.alert === 'exceeded'
          ? { tone: 'danger', text: t('exceeded', { amount: f.money(c.overspentCents) }) }
          : c.originalOverspentCents > 0 && from.length
            ? { tone: null, text: t('received', { amount: f.money(c.adjustedLimitCents - c.limitCents), from: from.join(', ') }) }
            : c.alert === 'exhausted'
              ? { tone: 'warn', text: t('exhausted') }
              : c.alert === 'warning'
                ? { tone: 'warn', text: t('warning', { pct: f.pct(c.usedPct) }) }
                : to.length
                  ? { tone: null, text: t('gave', { amount: f.money(c.limitCents - c.adjustedLimitCents), to: to.join(', ') }) }
                  : null
      const tone: 'warn' | 'danger' | null =
        c.alert === 'exceeded' ? 'danger' : c.originalOverspentCents > 0 || c.alert === 'none' ? null : 'warn'
      const key = categories.find((x) => x.id === c.categoryId)?.key
      return { ...c, name: name(c.categoryId), icon: categoryIcon(key), note, tone, important: c.alert !== 'none' || c.originalOverspentCents > 0 }
    })
    const extra = new Set(rows.filter((r) => !r.important).slice(0, MOBILE_EXTRA).map((r) => r.categoryId))
    return rows.map((r) => ({ ...r, visible: r.important || extra.has(r.categoryId) }))
  })
  protected readonly hiddenCount = computed(() => this.rows().filter((r) => !r.visible).length)
}
