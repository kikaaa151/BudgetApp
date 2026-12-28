import { afterNextRender, ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core'
import type { Dashboard } from '../../../data/selectors'
import { SectionHeaderComponent } from '../../ui/layout.components'
import { DayPipe, MoneyPipe, TPipe } from '../../ui/pipes'

@Component({
  selector: 'app-dash-trend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SectionHeaderComponent, TPipe, MoneyPipe, DayPipe],
  host: { style: 'display:block' },
  template: `
    @if (view(); as v) {
      <section aria-labelledby="dash-trend">
        <app-section-header headingId="dash-trend" [title]="'dashboard:trend.title' | t" />
        <div class="card">
          <p class="sm muted">
            @if (v.first && v.last) {
              {{
                'dashboard:trend.summary'
                  | t
                    : {
                        spent: (v.current.spentCents | money),
                        from: (v.first.period.start | day: 'monthShort'),
                        to: (v.last.period.start | day: 'monthShort'),
                        average: (d().trendAverageCents | money),
                      }
              }}
            } @else {
              {{ 'dashboard:trend.noHistory' | t: { spent: (v.current.spentCents | money) } }}
            }
          </p>
          <div
            class="chart"
            role="img"
            [attr.aria-label]="'dashboard:trend.chartLabel' | t: { average: (d().trendAverageCents | money), spent: (v.current.spentCents | money) }"
          >
            @for (p of v.bars; track p.start; let last = $last) {
              <i [class.cur]="last" [style.--v]="shown() ? p.value : 0"></i>
            }
            @if (v.first) {
              <span class="avg" [style.bottom.%]="v.avg * 100">
                <span class="num">{{ 'dashboard:trend.average' | t: { amount: (d().trendAverageCents | money) } }}</span>
              </span>
            }
          </div>
          <div class="axis" aria-hidden="true">
            @for (p of v.bars; track p.start; let last = $last) {
              <span>{{ p.start | day: 'monthShort' }}{{ last ? '*' : '' }}</span>
            }
          </div>
          <div class="legend">
            @if (v.first && v.last) {
              <span><i class="dash" aria-hidden="true"></i>{{ 'dashboard:trend.legendAverage' | t: { from: (v.first.period.start | day: 'monthShort'), to: (v.last.period.start | day: 'monthShort') } }}</span>
            }
            <span><i class="hatch" aria-hidden="true"></i>{{ 'dashboard:trend.legendCurrent' | t: { month: (v.current.period.start | day: 'monthShort'), date: (d().period.end | day) } }}</span>
          </div>
        </div>
      </section>
    }
  `,
})
export class DashTrendComponent {
  readonly d = input.required<Dashboard>()
  protected readonly shown = signal(false)

  protected readonly view = computed(() => {
    const d = this.d()
    const current = d.trend.at(-1)
    if (!current) return null
    const complete = d.trend.slice(0, -1).filter((p) => p.spentCents > 0)
    const max = Math.max(...d.trend.map((p) => p.spentCents), d.trendAverageCents, 1) * 1.15
    return {
      current,
      first: complete[0] ?? null,
      last: complete.at(-1) ?? null,
      avg: d.trendAverageCents / max,
      bars: d.trend.map((p) => ({ start: p.period.start, value: p.spentCents / max })),
    }
  })

  constructor() {
    afterNextRender(() => requestAnimationFrame(() => this.shown.set(true)))
  }
}
