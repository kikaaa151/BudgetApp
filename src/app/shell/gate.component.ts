import { NgComponentOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked, type Type } from '@angular/core'
import { ActivatedRoute, Router, RouterOutlet } from '@angular/router'
import { gateRedirect } from '../guards'
import { DataStore } from '../services/data-store'
import { ErrorStateComponent, LoadingStateComponent } from '../ui/feedback.components'

/**
 * Port of the React <Gate>: needs a space, shows loading / error, the migration offer,
 * and keeps onboarding and the app apart (route data `onboarding: true`).
 */
@Component({
  selector: 'app-gate',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, NgComponentOutlet, LoadingStateComponent, ErrorStateComponent],
  template: `
    @if (store.status() === 'loading') {
      <main class="page"><app-loading /></main>
    } @else if (store.status() === 'error') {
      <main class="page"><app-error-state (retry)="store.reload()" /></main>
    } @else if (store.migration()) {
      @if (migrationPage(); as page) {
        <ng-container *ngComponentOutlet="page" />
      } @else {
        <main class="page"><app-loading /></main>
      }
    } @else if (!redirect()) {
      <router-outlet />
    }
  `,
})
export class GateComponent {
  protected readonly store = inject(DataStore)
  private readonly router = inject(Router)
  private readonly onboarding = inject(ActivatedRoute).snapshot.data['onboarding'] === true
  protected readonly redirect = computed(() => gateRedirect(this.store, this.onboarding))
  protected readonly migrationPage = signal<Type<unknown> | null>(null)

  constructor() {
    effect(() => {
      const target = this.redirect()
      if (target) untracked(() => void this.router.navigateByUrl(target, { replaceUrl: true }))
    })
    effect(() => {
      if (this.store.migration() && !untracked(this.migrationPage))
        void import('../features/auth/move-local-data.page').then((m) => this.migrationPage.set(m.default))
    })
  }
}
