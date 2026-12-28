import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core'
import { Router, RouterOutlet } from '@angular/router'
import { cleanAuthUrl, initialRedirect } from '../lib/supabase'
import { AuthService } from './services/auth.service'
import { DataStore } from './services/data-store'
import { LoadingStateComponent } from './ui/feedback.components'

const SIGNED_OUT_ONLY = ['/login', '/register', '/forgot']

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, LoadingStateComponent],
  template: `
    @if (auth.ready()) {
      <router-outlet />
    } @else {
      <main class="page"><app-loading /></main>
    }
  `,
})
export class App {
  protected readonly auth = inject(AuthService)
  private readonly store = inject(DataStore)
  private readonly router = inject(Router)
  private pending = initialRedirect.callback || initialRedirect.recovery
  private navigated = false

  constructor() {
    // Like the React app, routing starts only once the stored session is known.
    effect(() => {
      if (!this.auth.ready() || this.navigated) return
      this.navigated = true
      untracked(() => this.router.initialNavigation())
    })

    // After an OAuth / e-mail link (`?code=` is exchanged by supabase-js), clean the URL and open the right screen.
    effect(() => {
      if (!this.auth.ready()) return
      const user = this.auth.user()
      const recovery = this.auth.recovery()
      untracked(() => {
        const path = this.path()
        let route: string | null = null
        if (recovery && user) route = path === '/reset-password' ? null : '/reset-password'
        else if (this.pending) route = user ? '/dashboard' : '/login'
        this.pending = false
        if (!route) return
        cleanAuthUrl(route)
        void this.router.navigateByUrl(route, { replaceUrl: true })
      })
    })

    // Screens that only make sense without a space (or without an account) move on once that changes.
    effect(() => {
      const space = this.store.space()
      untracked(() => {
        const path = this.path()
        if (space && path === '/start') void this.router.navigateByUrl('/dashboard', { replaceUrl: true })
        else if (space === 'cloud' && SIGNED_OUT_ONLY.includes(path)) void this.router.navigateByUrl('/dashboard', { replaceUrl: true })
      })
    })
  }

  private path(): string {
    const fromHash = window.location.hash.startsWith('#/') ? window.location.hash.slice(1) : this.router.url
    return fromHash.split('?')[0] ?? ''
  }
}
