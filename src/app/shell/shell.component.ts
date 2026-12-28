import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router'
import { filter, map } from 'rxjs'
import { ExpenseSheetComponent } from '../features/expenses/expense-sheet.component'
import { DataStore } from '../services/data-store'
import { ExpenseSheetService } from '../services/expense-sheet.service'
import { ButtonComponent } from '../ui/button.component'
import { IconComponent } from '../ui/icon.component'
import type { IconName } from '../ui/icons'
import { TPipe } from '../ui/pipes'
import { SyncStatusLineComponent } from './sync-status-line.component'

const ITEMS: readonly { to: string; icon: IconName; key: string }[] = [
  { to: '/dashboard', icon: 'house', key: 'nav.dashboard' },
  { to: '/expenses', icon: 'list', key: 'nav.expenses' },
  { to: '/assistant', icon: 'message-circle', key: 'nav.assistant' },
  { to: '/settings', icon: 'sliders', key: 'nav.settings' },
]
const FAB_ROUTES = ['/dashboard', '/expenses']

@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, IconComponent, ButtonComponent, TPipe, SyncStatusLineComponent, ExpenseSheetComponent],
  template: `
    <div class="shell">
      @if (store.space() === 'demo') {
        <div class="demo-bar">
          <span>{{ 'demo.banner' | t }}</span>
          <button type="button" class="link px-3" (click)="store.leave({ wipe: true })">{{ 'demo.leave' | t }}</button>
        </div>
      }
      <app-sync-status-line />
      <router-outlet />
    </div>

    <nav class="nav" [attr.aria-label]="'nav.main' | t">
      <span class="ind" aria-hidden="true" [style.transform]="'translateX(' + active() * 62 + 'px)'" [hidden]="active() < 0"></span>
      @for (item of items; track item.to) {
        <a [routerLink]="item.to" [attr.aria-current]="$index === active() ? 'page' : null">
          <app-icon [name]="item.icon" [size]="22" />
          <span class="sr-only">{{ item.key | t }}</span>
        </a>
      }
    </nav>
    <nav class="side" [attr.aria-label]="'nav.main' | t">
      <span class="ind" aria-hidden="true" [style.transform]="'translateY(' + active() * 64 + 'px)'" [hidden]="active() < 0"></span>
      @for (item of items; track item.to) {
        <a [routerLink]="item.to" [attr.aria-current]="$index === active() ? 'page' : null" [title]="item.key | t">
          <app-icon [name]="item.icon" [size]="22" />
          <span class="sr-only">{{ item.key | t }}</span>
        </a>
      }
    </nav>
    @if (withFab()) {
      <button appBtn variant="primary" icon="plus" type="button" class="fab" [attr.aria-label]="'actions.addExpense' | t" (click)="sheet.open()">
        {{ 'actions.add' | t }}
      </button>
    }
    @defer (on idle) {
      <app-expense-sheet />
    }
  `,
})
export class ShellComponent {
  protected readonly store = inject(DataStore)
  protected readonly sheet = inject(ExpenseSheetService)
  protected readonly items = ITEMS
  private readonly router = inject(Router)
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  )
  private readonly path = computed(() => this.url().split(/[?#]/)[0] ?? '')
  protected readonly active = computed(() => ITEMS.findIndex((i) => this.path() === i.to || this.path().startsWith(`${i.to}/`)))
  protected readonly withFab = computed(() => FAB_ROUTES.includes(this.path()))
}
