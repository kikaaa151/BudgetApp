import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core'
import { RouterLink } from '@angular/router'
import type { IsoDate } from '../../../core/period'
import type { Dashboard } from '../../../data/selectors'
import { I18n } from '../../services/i18n.service'
import { EmptyStateComponent, NoticeComponent, ProgressBarComponent } from '../../ui/feedback.components'
import { IconComponent } from '../../ui/icon.component'
import { DisclosureComponent, SectionHeaderComponent } from '../../ui/layout.components'
import { MoneyPipe, PctPipe, TPipe } from '../../ui/pipes'

function monthYear(date: IsoDate): string {
  const [year, month] = date.split('-')
  return `${Number(month)}/${year}`
}

@Component({
  selector: 'app-dash-savings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    SectionHeaderComponent,
    ProgressBarComponent,
    NoticeComponent,
    EmptyStateComponent,
    DisclosureComponent,
    IconComponent,
    TPipe,
    MoneyPipe,
    PctPipe,
  ],
  host: { style: 'display:block' },
  template: `
    <section aria-labelledby="dash-savings">
      <app-section-header headingId="dash-savings" [title]="'dashboard:savings.title' | t" link="/settings/savings" [linkLabel]="'dashboard:savings.edit' | t" />
      <div class="card">
        <div class="row-h">
          <span class="ico"><app-icon name="piggy-bank" /></span>
          <span class="name" style="white-space: normal">{{ 'dashboard:savings.thisMonth' | t }}</span>
          <span class="num big-md">{{ d().budget.savingsCents | money }}</span>
        </div>
        @if (d().budget.windfall.savingsCents > 0) {
          <p class="xs muted num mt-1">{{ 'dashboard:savings.extraNote' | t: { amount: (d().budget.windfall.savingsCents | money) } }}</p>
        }

        @if (goals().length === 0) {
          <app-empty class="divider mt-4" [title]="'dashboard:savings.noGoals' | t">
            <a class="link" routerLink="/settings/goals">{{ 'dashboard:savings.addGoal' | t }}</a>
          </app-empty>
        } @else {
          <div class="stack mt-4">
            @for (g of goals(); track g.id) {
              <div>
                <div class="row-h">
                  <span class="name sm">{{ g.name }}</span>
                  <span class="num sm strong">+{{ g.cents | money }}</span>
                </div>
                <app-progress [value]="g.progress / 100" [label]="'dashboard:savings.progress' | t: { name: g.name, pct: (g.progressRounded | pct) }" />
                <p class="xs muted num">{{ g.note }}</p>
                @if (g.status === 'done') {
                  <app-notice tone="ok" class="mt-1">{{ 'dashboard:savings.done' | t }}</app-notice>
                } @else if (g.status === 'on_track') {
                  <app-notice tone="ok" class="mt-1">{{ 'dashboard:savings.onTrack' | t }}</app-notice>
                } @else if (g.behind) {
                  <app-notice tone="warn" class="mt-1">{{ g.behind }}</app-notice>
                }
                @if (g.miniFirst) {
                  <app-notice tone="info" class="mt-1">{{ 'dashboard:savings.miniFirst' | t: { amount: (d().savings.miniReserveCents | money) } }}</app-notice>
                }
              </div>
            }
            @if (d().savings.unassignedCents > 0) {
              <div class="row-h">
                <span class="name sm">{{ 'dashboard:savings.unassigned' | t }}</span>
                <span class="num sm strong">{{ d().savings.unassignedCents | money }}</span>
              </div>
            }
          </div>
        }

        <app-disclosure class="divider mt-4 -mx-5 -mb-5" [summary]="'dashboard:savings.how' | t">
          <dl class="grid grid-cols-[1fr_auto] gap-y-1 px-5 pb-4 sm">
            <dt>{{ 'dashboard:savings.income' | t }}</dt>
            <dd class="pl-3 text-right num">{{ d().budget.incomeCents | money }}</dd>
            @if (d().budget.windfall.surplusCents > 0) {
              <dt>{{ 'dashboard:savings.extra' | t }}</dt>
              <dd class="pl-3 text-right num">+{{ d().budget.windfall.surplusCents | money }}</dd>
              @for (x of extraRows(); track x.label) {
                <dt class="pl-4 muted">{{ x.label }}</dt>
                <dd class="pl-3 text-right muted num">{{ x.cents | money }}</dd>
              }
            }
            <dt>{{ 'dashboard:savings.fixed' | t }}</dt>
            <dd class="pl-3 text-right num">{{ -d().budget.fixedCents | money: 'signed' }}</dd>
            <dt>
              {{
                d().budget.windfall.savingsCents > 0
                  ? ('dashboard:savings.savingsWithExtra' | t: { pct: (d().budget.savingsPct | pct) })
                  : ('dashboard:savings.savings' | t: { pct: (d().budget.savingsPct | pct) })
              }}
            </dt>
            <dd class="pl-3 text-right num">{{ -d().budget.savingsCents | money: 'signed' }}</dd>
            <dt class="divider pt-1 strong">{{ 'dashboard:savings.spendable' | t }}</dt>
            <dd class="divider pt-1 pl-3 text-right strong num">{{ d().budget.spendableCents | money }}</dd>
          </dl>
        </app-disclosure>
      </div>
      @if (goals().length) {
        <a class="link mx-1" routerLink="/settings/goals">{{ 'dashboard:savings.editGoals' | t }}</a>
      }
    </section>
  `,
})
export class DashSavingsComponent {
  readonly d = input.required<Dashboard>()
  private readonly i18n = inject(I18n)

  protected readonly extraRows = computed(() => {
    const w = this.d().budget.windfall
    return [
      { label: this.i18n.t('dashboard:savings.extraFixed'), cents: w.coveredFixedCents },
      { label: this.i18n.t('dashboard:savings.extraSavings'), cents: w.savingsCents },
      { label: this.i18n.t('dashboard:savings.extraSpending'), cents: w.spendingCents },
    ].filter((x) => x.cents > 0)
  })

  protected readonly goals = computed(() => {
    const d = this.d()
    const f = this.i18n.format()
    const t = (key: string, params?: Record<string, unknown>) => this.i18n.t(`dashboard:savings.${key}`, params)
    return [...d.savings.allocations]
      .sort((a, z) => z.cents - a.cents)
      .flatMap((a) => {
        const g = d.goals.find((x) => x.id === a.goalId)
        if (!g) return []
        const progress = g.targetCents ? (g.savedCents * 100) / g.targetCents : 100
        const values = { saved: f.money(g.savedCents), target: f.money(g.targetCents) }
        const note =
          g.kind === 'reserve' && g.reserveMonths
            ? t('reserveNote', { ...values, count: g.reserveMonths })
            : g.targetDate
              ? t('goalNote', { ...values, date: f.date(g.targetDate) })
              : t('goalNoDate', values)
        const behind =
          a.status === 'behind' && g.targetDate
            ? `${t('behind', { amount: f.money(a.shortfallCents) })} ${a.projectedDate ? t('projected', { date: monthYear(a.projectedDate) }) : t('nothingLeft')}`
            : null
        return [
          {
            id: g.id,
            name: g.name,
            cents: a.cents,
            status: a.status,
            progress,
            progressRounded: Math.round(progress),
            note,
            behind,
            miniFirst: g.kind === 'reserve' && a.status !== 'done' && g.savedCents < d.savings.miniReserveCents,
          },
        ]
      })
  })
}
