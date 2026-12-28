import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core'
import { RouterLink } from '@angular/router'
import type { SpaceKind } from '../../../data/repository'
import { isCloudConfigured } from '../../../lib/supabase'
import { DataStore } from '../../services/data-store'
import { ButtonComponent } from '../../ui/button.component'
import { NoticeComponent } from '../../ui/feedback.components'
import { LanguageSelectComponent } from '../../ui/form.components'
import { AccentButtonComponent, ThemeButtonComponent } from '../../ui/header.components'
import { StaggerDirective } from '../../ui/motion'
import { TPipe } from '../../ui/pipes'

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonComponent, NoticeComponent, LanguageSelectComponent, AccentButtonComponent, ThemeButtonComponent, StaggerDirective, TPipe],
  template: `
    <main class="page flex flex-col" appStagger>
      <div class="page-top">
        <span class="strong flex-1">{{ 'appName' | t }}</span>
        <app-accent-button />
        <app-theme-button />
      </div>

      <section class="card hero mt-2" aria-labelledby="start-title">
        <h1 id="start-title" class="big">{{ 'start.title' | t }}</h1>
        <p class="muted mt-2">{{ 'start.lead' | t }}</p>
      </section>

      <div class="stack mt-6">
        <div>
          <button appBtn variant="primary" type="button" [block]="true" [loading]="busy() === 'local'" [disabled]="busy() !== null" (click)="go('local')">
            {{ 'start.startLocal' | t }}
          </button>
          <p class="sm muted mt-2 px-2">{{ 'start.startLocalHint' | t }}</p>
        </div>
        <div>
          <button appBtn type="button" [block]="true" [loading]="busy() === 'demo'" [disabled]="busy() !== null" (click)="go('demo')">
            {{ 'start.demo' | t }}
          </button>
          <p class="sm muted mt-2 px-2">{{ 'start.demoHint' | t }}</p>
        </div>
        @if (cloud) {
          <div>
            <div class="grid grid-cols-2 gap-2">
              <a appBtn routerLink="/login">{{ 'start.login' | t }}</a>
              <a appBtn routerLink="/register">{{ 'start.register' | t }}</a>
            </div>
            <p class="sm muted mt-2 px-2">{{ 'start.loginHint' | t }}</p>
          </div>
        }
        @if (store.error()) {
          <app-notice tone="danger" [box]="true">{{ 'states.saveError' | t }}</app-notice>
        }
      </div>

      <footer class="card stack mt-8">
        <app-language-select />
        <p class="sm muted">{{ 'start.notAdvice' | t }}</p>
        <a class="link" routerLink="/privacy">{{ 'start.privacy' | t }}</a>
      </footer>
    </main>
  `,
})
export default class StartPage {
  protected readonly store = inject(DataStore)
  protected readonly cloud = isCloudConfigured
  protected readonly busy = signal<SpaceKind | null>(null)

  protected async go(kind: SpaceKind): Promise<void> {
    this.busy.set(kind)
    await this.store.start(kind)
    this.busy.set(null)
  }
}
