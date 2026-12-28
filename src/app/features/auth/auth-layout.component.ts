import { ChangeDetectionStrategy, Component, effect, inject, input, untracked } from '@angular/core'
import { Router, RouterLink } from '@angular/router'
import { DataStore } from '../../services/data-store'
import { AccentButtonComponent, ThemeButtonComponent } from '../../ui/header.components'
import { IconComponent } from '../../ui/icon.component'
import { TPipe } from '../../ui/pipes'

/** Splits "text <tag>link</tag> text" (i18next Trans markup) into its three parts. */
export function splitTag(text: string, tag: string): { before: string; inner: string; after: string } {
  const match = new RegExp(`^([\\s\\S]*)<${tag}>([\\s\\S]*)</${tag}>([\\s\\S]*)$`).exec(text)
  return match ? { before: match[1]!, inner: match[2]!, after: match[3]! } : { before: text, inner: '', after: '' }
}

/** Login screens leave as soon as the account space is active (the React SignedOutOnly redirect). */
export function leaveWhenSignedIn(): void {
  const store = inject(DataStore)
  const router = inject(Router)
  effect(() => {
    if (store.space() === 'cloud') untracked(() => void router.navigateByUrl('/dashboard', { replaceUrl: true }))
  })
}

/** Frame of the sign-in screens: back link, theme controls, title + lead, content card; brand panel on desktop. */
@Component({
  selector: 'app-auth-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent, AccentButtonComponent, ThemeButtonComponent, TPipe],
  template: `
    <main class="auth">
      <aside class="brand card hero" aria-hidden="true">
        <span class="mark"><app-icon name="wallet" [size]="26" /></span>
        <p class="big">{{ 'appName' | t }}</p>
        <p class="muted">{{ 'start.lead' | t }}</p>
      </aside>
      <div class="col">
        <div class="page-top">
          @if (back()) {
            <a class="round press" [routerLink]="back()" [attr.aria-label]="'actions.back' | t" [title]="'actions.back' | t">
              <app-icon name="arrow-left" />
            </a>
          }
          <span class="name">{{ 'appName' | t }}</span>
          <app-accent-button />
          <app-theme-button />
        </div>
        <div class="intro enter">
          <h1 tabindex="-1">{{ title() }}</h1>
          @if (lead()) {
            <p class="muted">{{ lead() }}</p>
          }
        </div>
        <div class="enter body">
          <ng-content />
        </div>
      </div>
    </main>
  `,
  styles: `
    .auth { min-height: 100dvh; max-width: 520px; margin: 0 auto; padding: 12px 16px calc(32px + var(--safe-b)); }
    .page-top .name { flex: 1; font-weight: 600; color: var(--muted); }
    .intro { margin: 20px 4px 24px; display: grid; gap: 8px; }
    h1 { font-size: var(--fs-xl); font-weight: 500; letter-spacing: -0.01em; line-height: 1.15; outline: none; }
    .body { --i: 1; display: grid; gap: 16px; }
    .brand { display: none; }
    @media (min-width: 1024px) {
      .auth { max-width: 1080px; display: grid; grid-template-columns: 1fr 480px; gap: 48px; align-items: center; padding: 48px 40px; }
      .brand { display: grid; align-content: end; gap: 12px; min-height: 560px; padding: 40px; }
      .brand .big { font-size: 64px; }
      .brand .muted { max-width: 36ch; font-size: var(--fs-lg); line-height: 1.4; }
      .mark { width: 56px; height: 56px; border-radius: var(--r-pill); display: grid; place-items: center; background: var(--acc); color: var(--on-acc); }
      .page-top .name { visibility: hidden; }
    }
  `,
})
export class AuthLayoutComponent {
  readonly title = input.required<string>()
  readonly lead = input<string | null>(null)
  readonly back = input<string | null>(null)
}
