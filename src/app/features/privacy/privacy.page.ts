import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { DataStore } from '../../services/data-store'
import { PageHeaderComponent } from '../../ui/header.components'
import { StaggerDirective } from '../../ui/motion'
import { TPipe } from '../../ui/pipes'

const SECTIONS = ['what', 'where', 'tracking', 'llm', 'control', 'advice', 'contact'] as const

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeaderComponent, StaggerDirective, TPipe],
  template: `
    <div class="page" style="max-width: 680px">
      <app-page-header [title]="'settings:privacy.title' | t" [back]="back()" [backLabel]="'settings:privacy.back' | t" />
      <main class="card prose mt-2" appStagger>
        <p class="sm muted pb-4">{{ 'settings:privacy.updated' | t }}</p>
        @for (key of sections; track key) {
          <section>
            <h2>{{ 'settings:privacy.' + key + 'Title' | t }}</h2>
            @if (key === 'where') {
              <p>{{ 'settings:privacy.whereNow' | t }}</p>
              <p>{{ 'settings:privacy.whereAccount' | t }}</p>
            } @else {
              <p>{{ 'settings:privacy.' + key | t }}</p>
            }
          </section>
        }
      </main>
    </div>
  `,
})
export default class PrivacyPage {
  private readonly store = inject(DataStore)
  protected readonly sections = SECTIONS
  protected readonly back = computed(() => (this.store.space() ? '/settings' : '/start'))
}
