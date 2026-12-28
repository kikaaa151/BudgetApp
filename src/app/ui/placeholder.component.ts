import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { EmptyStateComponent } from './feedback.components'
import { PageHeaderComponent } from './header.components'
import { TPipe } from './pipes'

/** `<app-placeholder title="Výdavky" />` – page header + "Pripravujeme" for screens not built yet. */
@Component({
  selector: 'app-placeholder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeaderComponent, EmptyStateComponent, TPipe],
  template: `
    <app-page-header [title]="title()" [back]="back()" />
    <div class="card"><app-empty [title]="'placeholder.title' | t" [body]="'placeholder.body' | t" /></div>
  `,
})
export class PlaceholderComponent {
  readonly title = input.required<string>()
  readonly back = input<string | null>(null)
}
