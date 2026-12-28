import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { RouterLink } from '@angular/router'
import { addDays } from '../../../core/period'
import type { PeriodBudget } from '../../../core/windfall'
import { DataStore } from '../../services/data-store'
import { ExpenseSheetService } from '../../services/expense-sheet.service'
import { I18n } from '../../services/i18n.service'
import { ButtonComponent } from '../../ui/button.component'
import { EmptyStateComponent, NoticeComponent, type Tone } from '../../ui/feedback.components'
import { PageHeaderComponent } from '../../ui/header.components'
import { IconComponent } from '../../ui/icon.component'
import { categoryIcon } from '../../ui/icons'
import { ListRowComponent, SectionHeaderComponent } from '../../ui/layout.components'
import { BigAmountComponent } from '../../ui/motion'
import { MoneyPipe, TPipe } from '../../ui/pipes'
import { DashCategoriesComponent } from './categories-section'
import { DashPaymentsComponent } from './due-payments'
import { DashSavingsComponent } from './savings-section'
import { DashTrendComponent } from './trend-section'

const RECENT_MOBILE = 3

const FIX_ROUTE: Record<Exclude<PeriodBudget['status'], 'ok'>, string> = {
  deficit: '/settings/fixed',
  below_minimums: '/settings/categories',
  reduced_savings: '/settings/savings',
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    PageHeaderComponent,
    ButtonComponent,
    NoticeComponent,
    EmptyStateComponent,
    IconComponent,
    ListRowComponent,
    SectionHeaderComponent,
    BigAmountComponent,
    DashCategoriesComponent,
    DashPaymentsComponent,
    DashSavingsComponent,
    DashTrendComponent,
    TPipe,
    MoneyPipe,
  ],
  template: `
    <app-page-header [title]="'nav.dashboard' | t" />
    <main class="dash-grid enter">
      <div class="span-all" style="--i: 0">
        <section class="card hero split" aria-labelledby="h-today">
          <div class="min-w-0">
            <h2 class="label" id="h-today">{{ 'dashboard:todayTitle' | t }}</h2>
            <app-big-amount data-testid="today-amount" [cents]="d().todayCents" />
            <p class="muted sm num">{{ 'dashboard:meta' | t: { count: d().pace.daysLeft, date: nextPayday() } }}</p>
            <div class="chips">
              <span class="chip" [title]="leftTitle()">
                <app-icon name="calendar-clock" />{{ 'dashboard:chips.left' | t }} <b class="num">{{ d().pace.totalRemainingCents | money }}</b>
              </span>
              @if (d().cash; as cash) {
                <span class="chip">
                  <app-icon name="landmark" />{{ 'dashboard:chips.balance' | t }} <b class="num">{{ cash.totalBalanceCents | money: 'signed' }}</b>
                </span>
                @if (cash.savingsBalanceCents > 0) {
                  <span class="chip">
                    <app-icon name="piggy-bank" />{{ 'dashboard:chips.savings' | t }} <b class="num">{{ cash.savingsBalanceCents | money }}</b>
                  </span>
                }
              }
            </div>
            <p class="sr-only">{{ leftTitle() }}</p>
            @if (alerts().length) {
              <div class="stack mt-4" style="gap: 8px">
                @for (a of alerts(); track a.key) {
                  <app-notice [tone]="a.tone">
                    {{ a.text }}
                    @if (a.fix) {
                      <a class="underline underline-offset-4 strong" [routerLink]="a.fix">{{ 'dashboard:status.fix' | t }}</a>
                    }
                  </app-notice>
                }
              </div>
            }
          </div>
          <button appBtn variant="primary" icon="plus" type="button" class="desk-only shrink-0" (click)="sheet.open()">
            {{ 'actions.addExpense' | t }}
          </button>
        </section>
      </div>

      <div style="--i: 1">
        <app-dash-categories [d]="d()" />
        <section aria-labelledby="dash-recent">
          <app-section-header headingId="dash-recent" [title]="'dashboard:recent.title' | t" link="/expenses" [linkLabel]="'dashboard:recent.all' | t" />
          <div class="inner">
            @for (e of recent(); track e.id; let i = $index) {
              <button
                appListRow
                type="button"
                [class.m-hide]="i >= recentMobile"
                [icon]="e.icon"
                [title]="e.title"
                [subtitle]="e.subtitle"
                [value]="e.amountCents | money"
                (click)="sheet.open(e.row)"
              ></button>
            } @empty {
              <app-empty [title]="'dashboard:recent.empty' | t" [body]="'dashboard:recent.emptyHint' | t" />
            }
          </div>
        </section>
      </div>

      <div style="--i: 2">
        <app-dash-payments [d]="d()" />
        <app-dash-savings [d]="d()" />
        <app-dash-trend [d]="d()" />
      </div>

      <p class="span-all xs muted mt-8 px-1" style="--i: 3">{{ 'start.notAdvice' | t }}</p>
    </main>
  `,
})
export default class DashboardPage {
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly sheet = inject(ExpenseSheetService)
  protected readonly d = this.store.dashboard
  protected readonly recentMobile = RECENT_MOBILE

  protected readonly nextPayday = computed(() => this.i18n.format().dayMonth(addDays(this.d().period.end, 1)))
  protected readonly leftTitle = computed(() => {
    const f = this.i18n.format()
    return this.i18n.t('dashboard:left', { remaining: f.money(this.d().pace.totalRemainingCents), total: f.money(this.d().pace.totalLimitCents) })
  })

  protected readonly alerts = computed(() => {
    const d = this.d()
    const f = this.i18n.format()
    const t = (key: string, params?: Record<string, unknown>) => this.i18n.t(`dashboard:${key}`, params)
    const cash = d.cash?.forecast ?? null
    const b = d.budget
    const out: { key: string; tone: Tone; text: string; fix?: string }[] = []
    if (cash && cash.shortfallCents > 0) {
      out.push({
        key: 'cash',
        tone: 'danger',
        text:
          cash.unpaidFixedCents > 0
            ? t('cash.shortfall', { balance: f.signedMoney(cash.balanceCents), unpaid: f.money(cash.unpaidFixedCents), shortfall: f.money(cash.shortfallCents) })
            : t('cash.shortfallPaid', { balance: f.signedMoney(cash.balanceCents), shortfall: f.money(cash.shortfallCents) }),
      })
    } else if (cash && cash.dailyCents < d.pace.dailyCents) {
      out.push({ key: 'cash', tone: 'info', text: t('cash.limited', { balance: f.signedMoney(cash.balanceCents) }) })
    }
    if (d.pace.uncoveredOverspendCents > 0)
      out.push({ key: 'uncovered', tone: 'danger', text: t('uncovered', { amount: f.money(d.pace.uncoveredOverspendCents) }) })
    if (b.status !== 'ok')
      out.push({
        key: 'status',
        tone: b.status === 'reduced_savings' ? 'warn' : 'danger',
        text: t(`status.${b.status}`, { amount: f.money(b.shortfallCents), requested: f.pct(b.requestedSavingsPct), max: f.pct(b.maxSavingsPct) }),
        fix: FIX_ROUTE[b.status],
      })
    return out
  })

  protected readonly recent = computed(() => {
    const categories = this.store.data().categories
    const f = this.i18n.format()
    return this.d().recent.map((e) => {
      const name = this.i18n.categoryName(categories, e.categoryId)
      return {
        id: e.id,
        row: e,
        amountCents: e.amountCents,
        icon: categoryIcon(categories.find((c) => c.id === e.categoryId)?.key),
        title: e.description || name,
        subtitle: `${name} · ${f.dayMonth(e.spentOn)}`,
      }
    })
  })
}
