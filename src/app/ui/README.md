# UI kit, services and conventions (Angular 22)

Standalone components, zoneless, signals, `ChangeDetectionStrategy.OnPush`, `@if/@for`, `inject()`.
Pages: `export default class XxxPage` with inline template, wrap content in `<div class="...">`; the shell
already provides page padding, nav, FAB and the expense sheet. Import UI from `src/app/ui` (barrel `index.ts`).
No emoji. All texts via i18n keys. Design reference: `docs/design/v2/mockup.html` (+ PNGs next to it);
`legacy-react/` holds the old React screens (behaviour reference only, deleted later).

## Services (`src/app/services`)

| Service | API |
| --- | --- |
| `DataStore` (`data-store.ts`) | signals: `space()` (`'demo' \| 'local' \| 'cloud' \| null`), `status()` (`loading/ready/error`), `error()`, `data()` (`AppData`), `today()` (`IsoDate`), `user()` (`AuthUser \| null`, cloud only), `sync()` (`SyncState`), `migration()` (`'upload' \| 'keep' \| null`), `dashboard()` (= `buildDashboard(data, today)`). Methods (all `Promise`): `start(kind)`, `leave({ wipe })`, `reload()`, `restore(data)`, `saveProfile(patch)`, `save(table, row \| rows)` (updatedAt is set for you), `remove(table, id \| ids)`, `syncNow()`, `signOut({ force? })` (throws `PendingChangesError`), `deleteAccount()`, `resolveMigration('upload' \| 'keep')`. Writes are optimistic; on failure they reload and rethrow – catch and show `common:states.saveError`. |
| `AuthService` | signals `ready`, `user`, `recovery`, `redirectError`; `endRecovery()`, `clearRedirectError()`. Supabase client: `supabase`, `isCloudConfigured`, `redirectUrl()`, `cleanAuthUrl()`, `providerSettings()` from `src/lib/supabase.ts`. |
| `I18n` | `lang()` signal, `languages`, `t(key, params?)` (reactive when read in templates/computed), `format()` → `Formatters` (`money`, `signedMoney`, `pct`, `dayMonth`, `date`, `monthShort`, `amountInput`, `locale`), `setLanguage(lng)`, `categoryName(categories, id)`. |
| `ThemeService` | `theme()` (`system/light/dark`), `resolved()`, `accent()` (`lime/sky/coral/amber/mint`), `setTheme(t)`, `cycleTheme()`, `setAccent(a)`, `cycleAccent()`. Exports `ACCENTS`, `ACCENT_COLORS`. |
| `ExpenseSheetService` | `open(expense?)`, `close()`, `isOpen()`, `expense()` (null = new). |
| `PwaUpdates`, `CrashHandler` | app-level, nothing to call. |

Framework-free helpers stay in `src/core`, `src/data`, `src/ai`, `src/import`, `src/lib`
(`lib/categories.ts`: `categoryLabel`, `categoryName`; `lib/format.ts`: `formatters(lang)`).
Pure feature helpers: `features/budget/forms.ts`, `features/expenses/expenseHelpers.ts`,
`features/import/importHelpers.ts`, `features/auth/{authErrors,resend}.ts`, `features/onboarding/steps.ts`,
`features/settings/overview.ts` (`settingsOverview(data, dashboard)`).

## Pipes (`ui/pipes.ts`, import `TPipe`, `MoneyPipe`, `DayPipe`, `PctPipe` or `I18N_PIPES`)

- `{{ 'dashboard:todayTitle' | t }}`, `{{ 'actions.showMore' | t: { count: n } }}` – default namespace `common`.
  Always write keys as quoted `'ns:key'` literals where possible (src/i18n/locales.test.ts checks they exist).
- `{{ cents | money }}`, `{{ cents | money: 'signed' }}` · `{{ iso | day }}` / `day: 'date'` / `day: 'monthShort'` · `{{ 85 | pct }}` (percent value).

## Components (selectors and inputs)

- `<app-icon name="plus" [size]="20" svgClass="spin" />` – lucide icon, aria-hidden. Names in `ui/icons.ts`
  (add more there). `categoryIcon(key)` maps default category keys to icons.
- `<button appBtn variant="primary|secondary|ghost|danger" size="md|sm" icon="plus" [loading] [disabled] [block]>` – also `<a appBtn routerLink>`.
- `<app-card>` (padding 20, radius 28) / `<app-card variant="inner">` (list surface). Plain classes `card`, `inner` work too.
- `<app-section-header title link linkLabel headingId>` (+ projected actions).
- `<app-list-group title link linkLabel>` with rows: `<a appListRow routerLink icon title subtitle value [strongValue]=false [chevron]=true>`,
  also `button[appListRow]`, `div[appListRow]`; project `<x lead>` for a leading control (e.g. `app-check`), other content goes before the value.
- `<app-disclosure summary [open]>` – details/summary.
- `<app-progress [value]="0..1" tone="warn|danger|null" label>` – hatched track, animated fill.
- `<app-notice tone="ok|warn|danger|info" [box]=false icon>` – inline status note; `[box]="true"` = bordered alert.
- `<app-loading [label]>`, `<app-error-state [title] [body] [retryable] (retry)>`, `<app-empty title body>` (+ projected action).
- `<app-toggle [(checked)] label [disabled]>` (role=switch), `<app-check [(checked)] label [disabled]>` (round checkbox).
- `<app-segmented [options]="[{value,label}]" [(value)] label>` – sliding indicator.
- `<app-field label hint error prefix suffix><input appControl ...></app-field>` – also select/textarea (`appControl` wires id/aria).
- `<app-money-input label hint error placeholder [large] [(cents)] [(invalid)]>` – parses "12,40", "1 200" to cents (null when empty/invalid).
- `<app-language-select (changed)="lng => ...">`.
- `<app-sheet [open] title (closeRequest)>` body + `<div sheet-actions>` footer (grid `auto 1fr`). Bottom sheet on mobile,
  centred dialog ≥1024px, focus trap, Escape, focus restore. Wrap heavy content in `@if (open)`.
- `<app-confirm [open] title message confirmLabel cancelLabel [danger] [busy] (confirm) (cancel)>`.
- `<app-page-header title [back]="'/settings'" backLabel [controls]=true>` – h1 + accent + theme buttons; projected extra buttons.
- `<app-theme-button>`, `<app-accent-button>`, `<app-accent-picker>` (swatches radiogroup).
- `<app-big-amount [cents] size="hero|md" [countUp]=true>`; `[appCountUp]="n" [format]="fn"` directive.
- `appStagger` directive on a container: children rise in sequence (or set `[style.--i]`).
- `<app-placeholder title back>` – "Pripravujeme" placeholder.

## CSS classes (`src/styles.css`, tokens are CSS variables)

Tokens: `--bg --surface --surface-2 --surface-solid --line --line-strong --text --muted --acc --on-acc --acc-ink
--ok --warn --danger --track --hatch --r-xl/lg/md/pill --fs-xs/sm/md/lg/xl/hero --t-fast/med/slow --ease-out/spring`.
Use `--acc-ink` for accent-coloured text (contrast-safe in light theme), `--acc` only for fills.
Classes: `num` (tabular), `muted`, `sm`, `xs`, `strong`, `ink`, `tone-ok|warn|danger`, `stack` (grid gap 14),
`sec-h`, `link`, `card`, `inner`, `pad`, `divider`, `round`, `press`, `btn btn-*`, `hero`, `big`, `big-md`, `chips`/`chip`,
`row`/`row-h`/`row-f`/`meta`/`pct`/`ico`/`amt` (category style rows), `li` (list row) with `.t b` / `.t span`,
`seg`, `search`, `day` (date group heading), `cats` (choice pills, `aria-pressed`), `suggest`, `palette`/`swatch`,
`amount-in` (big amount input), `chart`/`axis`/`legend`, `state`, `notice`, `note`, `enter` (stagger),
`cv-auto` (content-visibility for long lists), `m-hide` (hidden below 1024px), `desk-only`, `dash-grid` + `span-all`.
Tailwind v4 utilities are available for layout (`flex`, `grid`, `gap-3`, `mt-4`, `lg:...`). Motion: only transform/opacity;
everything is disabled under `prefers-reduced-motion`. Min target 44px, visible focus is global.

## Routes and screen files (owner: other agents unless noted)

| Route | File |
| --- | --- |
| /start, /privacy, /dashboard | `features/start/start.page.ts`, `features/privacy/privacy.page.ts`, `features/dashboard/dashboard.page.ts` (foundation) |
| /login /register /forgot /reset-password | `features/auth/{login,register,forgot,reset-password}.page.ts` |
| (Gate, migration offer) | `features/auth/move-local-data.page.ts` |
| /onboarding | `features/onboarding/onboarding.page.ts` |
| /expenses, /expenses/recurring | `features/expenses/{expenses,recurring}.page.ts`; sheet: `features/expenses/expense-sheet.component.ts` (`ExpenseSheetComponent`, `app-expense-sheet`) |
| /expenses/import | `features/import/import.page.ts` |
| /assistant | `features/assistant/assistant.page.ts` |
| /settings and /settings/{accounts,income,fixed,savings,goals,categories,appearance,account,data} | `features/settings/<name>.page.ts` |

Guards are handled by the router/shell: shell routes only render with a loaded space and finished onboarding;
the onboarding route redirects to /dashboard once `profile.onboardingDone` is true.
