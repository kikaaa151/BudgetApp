import { afterNextRender, ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, Injector, signal, untracked, viewChild } from '@angular/core'
import { Router } from '@angular/router'
import { balances, isSpendable } from '../../../data/accounts'
import { DataStore } from '../../services/data-store'
import { ButtonComponent } from '../../ui/button.component'
import { NoticeComponent } from '../../ui/feedback.components'
import { AccentButtonComponent, ThemeButtonComponent } from '../../ui/header.components'
import { IconComponent } from '../../ui/icon.component'
import { TPipe } from '../../ui/pipes'
import { CategoriesEditorComponent } from '../budget/categories-editor.component'
import { ensureDefaultCategories } from '../budget/default-categories'
import { FixedEditorComponent } from '../budget/fixed-editor.component'
import { DEFAULT_PAYDAY, DEFAULT_SAVINGS_PCT } from '../budget/forms'
import { GoalsEditorComponent } from '../budget/goals-editor.component'
import { IncomeEditorComponent } from '../budget/income-editor.component'
import { ProfilePaydayFieldComponent } from '../budget/payday-field.component'
import { SavingsEditorComponent } from '../budget/savings-editor.component'
import { BalancesStepComponent } from './balances-step.component'
import { OPTIONAL, parseStoredStep, SKIPPABLE, STEP_KEY, STEPS, type StepName } from './steps'

function storedStep(): number {
  try {
    return parseStoredStep(localStorage.getItem(STEP_KEY))
  } catch {
    return 0
  }
}

function storeStep(step: number | null): void {
  try {
    const name = step === null ? undefined : STEPS[step]
    if (!name) localStorage.removeItem(STEP_KEY)
    else localStorage.setItem(STEP_KEY, name)
  } catch {
    // storage unavailable
  }
}

type StepError = 'needIncome' | 'draft' | 'save' | null

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ButtonComponent,
    NoticeComponent,
    IconComponent,
    AccentButtonComponent,
    ThemeButtonComponent,
    TPipe,
    IncomeEditorComponent,
    ProfilePaydayFieldComponent,
    FixedEditorComponent,
    BalancesStepComponent,
    SavingsEditorComponent,
    GoalsEditorComponent,
    CategoriesEditorComponent,
  ],
  template: `
    <main class="onb">
      <aside class="steps" [attr.aria-label]="'onboarding:stepOf' | t: { step: step() + 1, total: steps.length }">
        <p class="brand">{{ 'appName' | t }}</p>
        <ol>
          @for (s of steps; track s; let i = $index) {
            <li [class.done]="i < step()" [class.cur]="i === step()" [attr.aria-current]="i === step() ? 'step' : null">
              <span class="n num">
                @if (i < step()) {
                  <app-icon name="check" [size]="16" />
                } @else {
                  {{ i + 1 }}
                }
              </span>
              <span>{{ 'onboarding:steps.' + s + '.title' | t }}</span>
            </li>
          }
        </ol>
      </aside>

      <div class="col">
        <div class="page-top">
          <p class="sm muted progress-text">{{ 'onboarding:stepOf' | t: { step: step() + 1, total: steps.length } }}</p>
          <app-accent-button />
          <app-theme-button />
        </div>
        <div class="bars" aria-hidden="true">
          @for (s of steps; track s; let i = $index) {
            <i [class.on]="i <= step()"></i>
          }
        </div>

        @for (name of [name()]; track name) {
          <div class="step" [class.back]="direction() < 0">
            <header class="intro">
              <h1 #heading tabindex="-1">{{ 'onboarding:steps.' + name + '.title' | t }}</h1>
              <p class="muted">{{ 'onboarding:steps.' + name + '.lead' | t }}</p>
              @if (optional(name)) {
                <p class="sm muted">{{ 'onboarding:steps.' + name + '.optional' | t }}</p>
              }
            </header>

            @switch (name) {
              @case ('income') {
                <app-income-editor [openAddWhenEmpty]="true" (draftChange)="draft.set($event)" />
                <div class="card payday"><app-profile-payday-field /></div>
              }
              @case ('fixed') {
                <app-fixed-editor [openAddWhenEmpty]="true" (draftChange)="draft.set($event)" />
              }
              @case ('balances') {
                <app-balances-step />
              }
              @case ('savings') {
                <div class="card"><app-savings-editor [(value)]="pct" /></div>
              }
              @case ('goals') {
                <app-goals-editor [level]="2" [reserveSavedDefaultCents]="savingsBalanceCents()" (draftChange)="draft.set($event)" />
              }
              @case ('categories') {
                <app-categories-editor (draftChange)="draft.set($event)" />
              }
            }
          </div>
        }

        <footer class="foot">
          @if (last()) {
            <p class="sm muted">{{ 'start.notAdvice' | t }}</p>
          }
          @if (shownError(); as e) {
            <app-notice tone="danger" [box]="true" role="alert">{{ e === 'save' ? ('states.saveError' | t) : ('onboarding:errors.' + e | t) }}</app-notice>
          }
          <div class="nav-btns">
            @if (step() > 0) {
              <button appBtn type="button" icon="arrow-left" [disabled]="busy()" (click)="goTo(step() - 1)">{{ 'actions.back' | t }}</button>
            }
            <button appBtn type="button" variant="primary" class="next" [loading]="busy()" (click)="next()">
              {{ last() ? ('onboarding:finish' | t) : ('actions.next' | t) }}
            </button>
          </div>
          @if (skippable()) {
            <div><button appBtn type="button" variant="ghost" [disabled]="busy()" (click)="goTo(step() + 1)">{{ 'onboarding:skip' | t }}</button></div>
          }
        </footer>
      </div>
    </main>
  `,
  styles: `
    .onb { min-height: 100dvh; max-width: 640px; margin: 0 auto; padding: 12px 16px calc(24px + var(--safe-b)); }
    .col { display: flex; flex-direction: column; min-height: calc(100dvh - 36px); }
    .progress-text { flex: 1; }
    .bars { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin: 4px 0 8px; }
    .bars i { height: 6px; border-radius: var(--r-pill); background: var(--track); position: relative; overflow: hidden; }
    .bars i::after { content: ''; position: absolute; inset: 0; border-radius: inherit; background: var(--acc); transform: scaleX(0); transform-origin: left;
      transition: transform var(--t-slow) var(--ease-out); }
    .bars i.on::after { transform: none; }
    :host-context([data-theme='light']) .bars i::after { background: var(--acc-ink); }
    .step { display: grid; gap: 16px; animation: step-in 380ms var(--ease-out) both; }
    .step.back { animation-name: step-back; }
    .intro { display: grid; gap: 8px; margin: 20px 4px 8px; }
    h1 { font-size: var(--fs-xl); font-weight: 500; letter-spacing: -0.01em; line-height: 1.15; outline: none; }
    .payday { padding: 16px 20px; }
    .foot { margin-top: auto; padding-top: 32px; display: grid; gap: 12px; }
    .nav-btns { display: flex; flex-wrap: wrap; gap: 8px; border-top: 1px solid var(--line); padding-top: 20px; }
    .next { flex: 1; }
    .steps { display: none; }
    @keyframes step-in { from { opacity: 0; transform: translateX(24px); } }
    @keyframes step-back { from { opacity: 0; transform: translateX(-24px); } }
    @media (min-width: 1024px) {
      .onb { max-width: 1120px; display: grid; grid-template-columns: 300px minmax(0, 640px); gap: 56px; justify-content: center; padding: 40px; }
      .col { min-height: calc(100dvh - 80px); }
      .steps { display: block; position: sticky; top: 40px; align-self: start; padding: 28px 24px; border-radius: var(--r-xl); background: var(--surface); border: 1px solid var(--line); }
      .brand { font-size: var(--fs-lg); font-weight: 600; margin: 0 8px 20px; }
      .steps ol { display: grid; gap: 4px; }
      .steps li { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 4px 8px; border-radius: var(--r-pill); color: var(--muted); font-size: var(--fs-sm); font-weight: 600; }
      .steps li.cur { color: var(--text); background: var(--surface-2); }
      .steps .n { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; border: 1.5px solid var(--line-strong); flex: none; font-size: var(--fs-xs); }
      .steps li.cur .n { background: var(--acc); color: var(--on-acc); border-color: transparent; }
      .steps li.done .n { background: var(--surface-2); color: var(--acc-ink); }
      .bars { display: none; }
    }
  `,
})
export default class OnboardingPage {
  private readonly store = inject(DataStore)
  private readonly router = inject(Router)
  private readonly injector = inject(Injector)
  protected readonly steps = STEPS
  protected readonly step = signal(storedStep())
  protected readonly direction = signal(1)
  protected readonly pct = signal(this.store.data().profile?.savingsPct ?? DEFAULT_SAVINGS_PCT)
  protected readonly draft = signal(false)
  protected readonly error = signal<StepError>(null)
  protected readonly busy = signal(false)
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading')
  private readonly balancesStep = viewChild(BalancesStepComponent)

  protected readonly name = computed<StepName>(() => STEPS[this.step()] ?? 'income')
  protected readonly last = computed(() => this.step() === STEPS.length - 1)
  protected readonly skippable = computed(() => SKIPPABLE.has(this.name()))
  protected readonly optional = (name: StepName) => OPTIONAL.has(name)
  protected readonly shownError = computed(() => {
    const error = this.error()
    return (error === 'draft' && !this.draft()) || (error === 'needIncome' && this.store.data().income_sources.length > 0) ? null : error
  })
  protected readonly savingsBalanceCents = computed(() => {
    const data = this.store.data()
    const all = balances(data)
    return data.accounts.filter((a) => !isSpendable(a)).reduce((sum, a) => sum + (all.get(a.id) ?? a.balanceCents), 0)
  })

  constructor() {
    ensureDefaultCategories()
    let profileInit = false
    effect(() => {
      if (this.store.data().profile || profileInit) return
      profileInit = true
      untracked(() =>
        this.store.saveProfile({ payday: DEFAULT_PAYDAY, savingsPct: DEFAULT_SAVINGS_PCT, onboardingDone: false }).catch(() => {
          profileInit = false
        }),
      )
    })
  }

  protected goTo(next: number): void {
    this.direction.set(next < this.step() ? -1 : 1)
    this.draft.set(false)
    this.error.set(null)
    this.step.set(next)
    storeStep(next)
    afterNextRender(
      () => {
        window.scrollTo(0, 0)
        this.heading()?.nativeElement.focus({ preventScroll: true })
      },
      { injector: this.injector },
    )
  }

  private async finish(): Promise<void> {
    this.busy.set(true)
    try {
      await this.store.saveProfile({ onboardingDone: true, savingsPct: this.pct(), payday: this.store.data().profile?.payday ?? DEFAULT_PAYDAY })
      storeStep(null)
      void this.router.navigateByUrl('/dashboard', { replaceUrl: true })
    } catch {
      this.error.set('save')
      this.busy.set(false)
    }
  }

  protected async next(): Promise<void> {
    const name = this.name()
    if (this.draft()) return this.error.set('draft')
    if (name === 'income' && this.store.data().income_sources.length === 0) return this.error.set('needIncome')
    const balancesStep = this.balancesStep()
    if (name === 'balances' && balancesStep) {
      this.busy.set(true)
      this.error.set(null)
      try {
        const valid = await balancesStep.submit()
        this.busy.set(false)
        if (!valid) return
      } catch {
        this.busy.set(false)
        return this.error.set('save')
      }
    }
    if (name === 'savings') {
      this.busy.set(true)
      try {
        await this.store.saveProfile({ savingsPct: this.pct() })
      } catch {
        this.busy.set(false)
        return this.error.set('save')
      }
      this.busy.set(false)
    }
    if (this.last()) return this.finish()
    this.goTo(this.step() + 1)
  }
}
