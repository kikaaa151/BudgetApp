import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { RouterLink } from '@angular/router'
import type { Classification } from '../../../ai/classifier'
import { dueItems, type DueItem } from '../../../core/cash'
import { sum } from '../../../core/money'
import { addDays, periodFor } from '../../../core/period'
import { balanceLink, defaultAccount, spendableAccounts } from '../../../data/accounts'
import { fixedPaymentRow } from '../../../data/payments'
import type { FixedPaymentRow } from '../../../data/types'
import {
  buildCandidates,
  guessMapping,
  parseCsv,
  type ColumnMapping,
  type DateFormat,
  type ImportCandidate,
  type ImportRowError,
  type ParsedCsv,
} from '../../../import/csv'
import { newId, nowStamp } from '../../../lib/id'
import { DataStore } from '../../services/data-store'
import { I18n } from '../../services/i18n.service'
import {
  ButtonComponent,
  CheckCircleComponent,
  DayPipe,
  FieldComponent,
  FieldControlDirective,
  IconComponent,
  MoneyPipe,
  NoticeComponent,
  PageHeaderComponent,
  ProgressBarComponent,
  TPipe,
} from '../../ui'
import { injectCategoryOptions, injectClassifier } from '../expenses/expense-tools'
import {
  alreadyPaidFixed,
  checkMapping,
  checkParsed,
  decodeCsv,
  defaultSelection,
  matchFixedRows,
  MAX_FILE_BYTES,
  toExpenses,
  type CsvEncoding,
  type FileProblem,
} from './importHelpers'

const STEPS = ['file', 'mapping', 'preview', 'confirm'] as const
const DATE_FORMATS: readonly DateFormat[] = ['DD.MM.YYYY', 'YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY']
const PREVIEW_ROWS = 5

interface LoadedFile {
  name: string
  encoding: CsvEncoding
  csv: ParsedCsv
}

interface Review {
  candidates: ImportCandidate[]
  errors: ImportRowError[]
  skippedIncome: number
  predictions: Map<number, Classification | null>
  fixedMatches: Map<number, DueItem>
  paidBefore: Map<number, FixedPaymentRow>
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    PageHeaderComponent,
    ButtonComponent,
    CheckCircleComponent,
    FieldComponent,
    FieldControlDirective,
    IconComponent,
    NoticeComponent,
    ProgressBarComponent,
    TPipe,
    MoneyPipe,
    DayPipe,
  ],
  template: `
    <div class="imp" [class.wide]="step() === 2 && !done()">
      <app-page-header [title]="'import:title' | t" back="/expenses" [backLabel]="'import:back' | t" />

      @if (done(); as d) {
        <section class="card stack rise" role="status">
          <app-notice tone="ok">
            <b>{{ d.expenses || !d.payments ? ('import:done.title' | t: { count: d.expenses }) : ('import:done.paymentsOnly' | t: { count: d.payments }) }}</b>
          </app-notice>
          @if (d.expenses && d.payments) {
            <p class="sm">{{ 'import:done.payments' | t: { count: d.payments } }}</p>
          }
          <p class="sm muted">{{ 'import:done.hint' | t }}</p>
          <div class="actions start">
            <a appBtn variant="primary" routerLink="/expenses">{{ 'import:done.show' | t }}</a>
            <button appBtn type="button" (click)="restart()">{{ 'import:done.another' | t }}</button>
          </div>
        </section>
      } @else {
        <div class="steph">
          <p class="sm muted">{{ 'import:step' | t: { n: step() + 1, total: steps.length } }}</p>
          <h2>{{ stepTitle() }}</h2>
          <app-progress [value]="(step() + 1) / steps.length" [label]="'import:step' | t: { n: step() + 1, total: steps.length }" />
        </div>

        @switch (step()) {
          @case (0) {
            <section class="card stack rise">
              <p class="sm muted">{{ 'import:file.intro' | t }}</p>
              <div
                class="drop"
                [class.over]="dragging()"
                (dragover)="$event.preventDefault(); dragging.set(true)"
                (dragleave)="dragging.set(false)"
                (drop)="onDrop($event)"
              >
                <span class="picker">
                  <span class="btn btn-secondary" aria-hidden="true"><app-icon name="file-up" />{{ 'import:file.choose' | t }}</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    [attr.aria-label]="'import:file.choose' | t"
                    aria-describedby="csv-file-hint"
                    (change)="onPick($event)"
                  />
                </span>
                <p id="csv-file-hint" class="sm muted">{{ (dragging() ? 'import:file.dropActive' : 'import:file.drop') | t }}</p>
              </div>
              <div aria-live="polite" class="notes">
                @if (reading()) {
                  <p class="sm muted">{{ 'import:file.reading' | t }}</p>
                }
                @if (problem(); as p) {
                  <div role="alert"><app-notice tone="danger">{{ problemText(p) }}</app-notice></div>
                }
                @if (file(); as f) {
                  <app-notice tone="ok">{{ 'import:file.chosen' | t: { name: f.name, count: f.csv.rows.length } }}</app-notice>
                  @if (f.encoding === 'windows-1250') {
                    <app-notice tone="info">{{ 'import:file.encoding' | t }}</app-notice>
                  }
                }
              </div>
              <div class="actions">
                <span></span>
                <button appBtn type="button" variant="primary" [disabled]="!file() || reading()" (click)="step.set(1)">{{ 'actions.next' | t }}</button>
              </div>
            </section>
          }
          @case (1) {
            @if (file(); as f) {
              @if (mapping(); as m) {
                <section class="card stack rise">
                  <p class="sm muted">{{ 'import:mapping.intro' | t }}</p>
                  <div class="grid2">
                    <app-field [label]="'import:mapping.date' | t" [error]="mappingProblem() === 'sameColumn' ? ('import:mapping.sameColumn' | t) : null">
                      <select appControl (change)="setMap({ date: +$any($event.target).value })">
                        @for (o of columnOptions(); track o.value) {
                          <option [value]="o.value" [selected]="o.value === m.date">{{ o.label }}</option>
                        }
                      </select>
                    </app-field>
                    <app-field [label]="'import:mapping.dateFormat' | t">
                      <select appControl (change)="setMap({ dateFormat: $any($event.target).value })">
                        @for (d of dateFormats; track d) {
                          <option [value]="d" [selected]="d === m.dateFormat">{{ dateFormatLabel(d) }}</option>
                        }
                      </select>
                    </app-field>
                    <app-field [label]="'import:mapping.amount' | t">
                      <select appControl (change)="setMap({ amount: +$any($event.target).value })">
                        @for (o of columnOptions(); track o.value) {
                          <option [value]="o.value" [selected]="o.value === m.amount">{{ o.label }}</option>
                        }
                      </select>
                    </app-field>
                    <app-field [label]="'import:mapping.sign' | t">
                      <select appControl (change)="setMap({ signMode: $any($event.target).value })">
                        <option value="negative_is_expense" [selected]="m.signMode === 'negative_is_expense'">{{ 'import:mapping.signNegative' | t }}</option>
                        <option value="all_expenses" [selected]="m.signMode === 'all_expenses'">{{ 'import:mapping.signAll' | t }}</option>
                      </select>
                    </app-field>
                    <app-field
                      [label]="'import:mapping.description' | t"
                      [error]="mappingProblem() === 'noDescription' ? ('import:mapping.noDescription' | t) : null"
                    >
                      <select appControl (change)="setDescription(0, $any($event.target).value)">
                        @for (o of columnOptions(); track o.value) {
                          <option [value]="o.value" [selected]="o.value === m.description[0]">{{ o.label }}</option>
                        }
                      </select>
                    </app-field>
                    <app-field [label]="'import:mapping.description2' | t">
                      <select appControl (change)="setDescription(1, $any($event.target).value)">
                        <option value="" [selected]="m.description[1] === undefined">{{ 'import:mapping.none' | t }}</option>
                        @for (o of columnOptions(); track o.value) {
                          <option [value]="o.value" [selected]="o.value === m.description[1]">{{ o.label }}</option>
                        }
                      </select>
                    </app-field>
                  </div>
                  <div class="stack-s">
                    <h3 class="sm strong">{{ 'import:mapping.preview' | t }}</h3>
                    <div class="table-wrap" tabindex="0" role="region" [attr.aria-label]="'import:mapping.previewLabel' | t: { count: previewRows }">
                      <table class="sm">
                        <thead>
                          <tr>
                            @for (o of columnOptions(); track o.value) {
                              <th scope="col" [class.mapped]="roleOf(o.value, m)">
                                @if (roleOf(o.value, m); as role) {
                                  <span class="xs role">{{ roleLabel(role) }}</span>
                                }
                                {{ o.label }}
                              </th>
                            }
                          </tr>
                        </thead>
                        <tbody>
                          @for (row of previewData(); track $index) {
                            <tr>
                              @for (o of columnOptions(); track o.value) {
                                <td>{{ row[o.value] ?? '' }}</td>
                              }
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div class="actions">
                    <button appBtn type="button" (click)="step.set(0)">{{ 'actions.back' | t }}</button>
                    <button appBtn type="button" variant="primary" [disabled]="!!mappingProblem()" (click)="goToPreview()">{{ 'actions.next' | t }}</button>
                  </div>
                </section>
              }
            }
          }
          @case (2) {
            @if (review(); as r) {
              <div class="stack rise">
                <p class="sm muted intro">{{ 'import:preview.intro' | t }}</p>
                <dl class="counts">
                  @for (c of counts(); track c.key) {
                    <div class="chip">
                      <dt class="muted">{{ c.label }}</dt>
                      <dd class="num strong">{{ c.value }}</dd>
                    </div>
                  }
                </dl>

                @if (r.errors.length) {
                  <section class="card stack-s">
                    <h3 class="sm strong">{{ 'import:preview.errorsTitle' | t }}</h3>
                    <ul class="plain stack-s">
                      @for (e of r.errors; track e.line) {
                        <li>
                          <app-notice tone="warn">{{ 'import:preview.errorLine' | t: { line: e.line, reason: reasonText(e.reason) } }}</app-notice>
                        </li>
                      }
                    </ul>
                  </section>
                }

                @if (r.candidates.length === 0) {
                  <app-notice tone="danger">{{ 'import:preview.noCandidates' | t }}</app-notice>
                } @else {
                  <div class="inner">
                    <label class="li all">
                      <button type="button" class="check press" role="checkbox" [attr.aria-checked]="allState()" (click)="toggleAll()">
                        <span><app-icon [name]="allState() === 'mixed' ? 'minus' : 'check'" [size]="16" /></span>
                      </button>
                      <span class="sm strong">{{ 'import:preview.selectAll' | t }}</span>
                    </label>
                    <ul class="plain" [attr.aria-label]="'import:preview.listLabel' | t">
                      @for (c of r.candidates; track c.line) {
                        <li class="cand">
                          <app-check
                            [checked]="selected().has(c.line)"
                            (checkedChange)="toggle(c.line, $event)"
                            [label]="'import:preview.include' | t: { name: c.description }"
                          />
                          <div class="info">
                            <p class="desc" [title]="c.description">{{ c.description }}</p>
                            <p class="xs muted num">{{ c.date | day: 'date' }} · {{ 'import:preview.line' | t: { line: c.line } }}</p>
                            @if (c.duplicate === 'imported') {
                              <app-notice tone="info">{{ 'import:preview.imported' | t }}</app-notice>
                            } @else if (c.duplicate === 'possible') {
                              <app-notice tone="warn">{{ 'import:preview.possible' | t }}</app-notice>
                            }
                            @if (r.paidBefore.get(c.line); as paid) {
                              <app-notice tone="warn">{{ 'import:preview.alreadyPaid' | t: { name: fixedName(paid.fixedId) } }}</app-notice>
                            }
                            @if (isLow(c) && selected().has(c.line) && !isPayment(c)) {
                              <app-notice tone="warn">{{ 'import:preview.lowConfidence' | t }}</app-notice>
                            }
                          </div>
                          <p class="num amt">{{ c.amountCents | money }}</p>
                          <div class="ctl">
                            @if (r.fixedMatches.get(c.line); as match) {
                              <label class="pay">
                                <app-check
                                  [checked]="asPayment().has(c.line)"
                                  (checkedChange)="togglePayment(c.line, $event)"
                                  [label]="'import:preview.fixedPayment' | t: { name: fixedName(match.fixedId) }"
                                />
                                <span class="sm" aria-hidden="true">{{ 'import:preview.fixedPayment' | t: { name: fixedName(match.fixedId) } }}</span>
                              </label>
                            }
                            @if (!isPayment(c)) {
                              <div class="field">
                                <div class="in" [class.warn]="isLow(c) && selected().has(c.line)">
                                  <select
                                    [attr.aria-label]="'import:preview.categoryFor' | t: { name: c.description }"
                                    (change)="override(c.line, $any($event.target).value)"
                                  >
                                    @for (o of categoryOptions(); track o.value) {
                                      <option [value]="o.value" [selected]="o.value === categoryFor(c)">{{ o.label }}</option>
                                    }
                                  </select>
                                  <app-icon name="chevron-down" class="affix" />
                                </div>
                              </div>
                            }
                          </div>
                        </li>
                      }
                    </ul>
                  </div>
                }
                <p class="sm strong num" aria-live="polite">{{ 'import:preview.selected' | t: { count: chosen().length, amount: chosenTotal() | money } }}</p>
                @if (showSelectionError() && chosen().length === 0) {
                  <div role="alert"><app-notice tone="danger">{{ 'import:preview.nothingSelected' | t }}</app-notice></div>
                }
                <div class="actions">
                  <button appBtn type="button" (click)="step.set(1)">{{ 'actions.back' | t }}</button>
                  <button appBtn type="button" variant="primary" [disabled]="r.candidates.length === 0" (click)="toConfirm()">
                    {{ 'actions.next' | t }}
                  </button>
                </div>
              </div>
            }
          }
          @case (3) {
            <section class="card stack rise">
              <div>
                @if (chosenExpenses().length) {
                  <p class="strong">{{ 'import:confirm.intro' | t: { count: chosenExpenses().length, amount: expensesTotal() | money } }}</p>
                }
                @if (paymentRows().length) {
                  <p class="strong">{{ 'import:confirm.payments' | t: { count: paymentRows().length, amount: paymentsTotal() | money } }}</p>
                }
                @if (dateRange(); as range) {
                  <p class="sm muted num">{{ 'import:confirm.range' | t: { from: range[0] | day: 'date', to: range[1] | day: 'date' } }}</p>
                }
              </div>
              @if (byCategory().length) {
                <div class="stack-s">
                  <h3 class="sm strong">{{ 'import:confirm.byCategory' | t }}</h3>
                  <dl class="inner sums">
                    @for (row of byCategory(); track row.id) {
                      <div>
                        <dt>{{ row.name }}</dt>
                        <dd class="num">{{ row.cents | money }}</dd>
                      </div>
                    }
                  </dl>
                </div>
              }
              @if (paymentRows().length) {
                <div class="stack-s">
                  <h3 class="sm strong">{{ 'import:confirm.paymentsTitle' | t }}</h3>
                  <dl class="inner sums">
                    @for (p of paymentRows(); track p.line) {
                      <div>
                        <dt>{{ p.name }}</dt>
                        <dd class="num">{{ p.amountCents | money }}</dd>
                      </div>
                    }
                  </dl>
                </div>
              }
              @if (accounts().length > 1) {
                <app-field [label]="'import:confirm.account' | t">
                  <select appControl (change)="accountId.set($any($event.target).value)">
                    @for (a of accounts(); track a.id) {
                      <option [value]="a.id" [selected]="a.id === accountId()">{{ a.name }}</option>
                    }
                  </select>
                </app-field>
              }
              @if (learns()) {
                <app-notice tone="info">{{ 'import:confirm.learn' | t }}</app-notice>
              }
              @if (saveError()) {
                <div role="alert"><app-notice tone="danger">{{ 'common:states.saveError' | t }}</app-notice></div>
              }
              <div class="actions">
                <button appBtn type="button" [disabled]="busy()" (click)="step.set(2)">{{ 'actions.back' | t }}</button>
                <button appBtn type="button" variant="primary" [loading]="busy()" (click)="runImport()">
                  {{ busy() ? ('common:states.saving' | t) : ('import:confirm.submit' | t: { count: chosen().length }) }}
                </button>
              </div>
            </section>
          }
        }
      }
    </div>
  `,
  styles: `
    .imp {
      display: grid;
      gap: 16px;
      max-width: 760px;
    }
    .imp.wide {
      max-width: none;
    }
    .rise {
      animation: rise 520ms var(--ease-out) both;
    }
    .steph {
      display: grid;
      gap: 4px;
      padding: 0 4px;
    }
    .steph h2 {
      font-size: var(--fs-lg);
      font-weight: 600;
    }
    .steph app-progress {
      margin: 8px 0 0;
    }
    .stack-s {
      display: grid;
      gap: 8px;
    }
    .notes {
      display: grid;
      gap: 6px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-top: 16px;
      border-top: 1px solid var(--line);
    }
    .actions.start {
      justify-content: flex-start;
      border-top: 0;
      padding-top: 4px;
    }
    .drop {
      display: grid;
      justify-items: start;
      gap: 12px;
      padding: 20px;
      border-radius: var(--r-lg);
      border: 1.5px dashed var(--line-strong);
      transition:
        background-color var(--t-fast),
        border-color var(--t-fast);
    }
    .drop.over {
      border-color: var(--acc-ink);
      background: var(--surface-2);
    }
    .picker {
      position: relative;
      display: inline-flex;
      border-radius: var(--r-pill);
    }
    .picker:focus-within {
      outline: 2px solid var(--acc-ink);
      outline-offset: 3px;
    }
    .picker input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      opacity: 0;
      cursor: pointer;
    }
    .grid2 {
      display: grid;
      gap: 16px;
    }
    @media (min-width: 640px) {
      .grid2 {
        grid-template-columns: 1fr 1fr;
        align-items: start;
      }
    }
    .table-wrap {
      overflow-x: auto;
      border: 1px solid var(--line);
      border-radius: var(--r-md);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
    }
    th,
    td {
      padding: 8px 12px;
      white-space: nowrap;
      max-width: 16rem;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    th {
      font-weight: 600;
      vertical-align: bottom;
      border-bottom: 1px solid var(--line);
    }
    th.mapped {
      background: var(--surface-2);
    }
    th .role {
      display: block;
      color: var(--acc-ink);
    }
    tbody tr + tr td {
      border-top: 1px solid var(--line);
    }
    .intro {
      max-width: 60ch;
      padding: 0 4px;
    }
    .counts {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .counts .chip {
      gap: 8px;
      margin: 0;
    }
    .plain {
      list-style: none;
      padding: 0;
    }
    .all {
      min-height: 56px;
      cursor: pointer;
      padding-left: 6px;
    }
    .check[aria-checked='mixed'] span {
      background: var(--acc);
      border-color: var(--acc);
    }
    .check[aria-checked='mixed'] svg.i {
      opacity: 1;
    }
    .cand {
      display: grid;
      grid-template-columns: 44px minmax(0, 1fr) auto;
      gap: 6px 10px;
      align-items: start;
      padding: 10px 16px 12px 6px;
      border-top: 1px solid var(--line);
      content-visibility: auto;
      contain-intrinsic-size: auto 132px;
    }
    .info {
      display: grid;
      gap: 4px;
      min-width: 0;
      padding-top: 10px;
    }
    .desc {
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .cand .amt {
      padding-top: 10px;
      text-align: right;
    }
    .ctl {
      grid-column: 2 / -1;
      display: grid;
      gap: 6px;
    }
    .ctl .in {
      min-height: 44px;
    }
    .ctl .in select {
      min-height: 42px;
    }
    .ctl .in.warn {
      border-color: var(--warn);
    }
    .pay {
      display: flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      margin-left: -10px;
    }
    @media (min-width: 1024px) {
      .cand {
        grid-template-columns: 44px minmax(0, 1fr) 260px 120px;
        align-items: center;
      }
      .info,
      .cand .amt {
        padding-top: 0;
      }
      .desc {
        white-space: normal;
      }
      .ctl {
        grid-column: 3;
        grid-row: 1;
      }
      .cand .amt {
        grid-column: 4;
        grid-row: 1;
      }
    }
    .sums > div {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 16px;
      font-size: var(--fs-sm);
    }
    .sums > div + div {
      border-top: 1px solid var(--line);
    }
  `,
})
export default class ImportPage {
  private readonly store = inject(DataStore)
  private readonly i18n = inject(I18n)
  protected readonly categoryOptions = injectCategoryOptions()
  private readonly classifier = injectClassifier()

  protected readonly steps = STEPS
  protected readonly dateFormats = DATE_FORMATS
  protected readonly previewRows = PREVIEW_ROWS

  protected readonly step = signal(0)
  protected readonly file = signal<LoadedFile | null>(null)
  protected readonly problem = signal<FileProblem | 'type' | null>(null)
  protected readonly reading = signal(false)
  protected readonly dragging = signal(false)
  protected readonly mapping = signal<ColumnMapping | null>(null)
  protected readonly review = signal<Review | null>(null)
  protected readonly selected = signal<ReadonlySet<number>>(new Set())
  private readonly overrides = signal<Readonly<Record<number, string>>>({})
  protected readonly showSelectionError = signal(false)
  protected readonly busy = signal(false)
  protected readonly saveError = signal(false)
  protected readonly done = signal<{ expenses: number; payments: number } | null>(null)
  protected readonly asPayment = signal<ReadonlySet<number>>(new Set())
  protected readonly accountId = signal(defaultAccount(this.store.data().accounts)?.id ?? '')

  protected readonly accounts = computed(() => spendableAccounts(this.store.data().accounts))
  protected readonly stepTitle = computed(() => this.i18n.t(`import:steps.${STEPS[this.step()]}`))
  protected readonly mappingProblem = computed(() => {
    const m = this.mapping()
    return m ? checkMapping(m) : null
  })
  protected readonly columnOptions = computed(() =>
    (this.file()?.csv.headers ?? []).map((h, i) => ({ value: i, label: h || this.i18n.t('import:mapping.column', { n: i + 1 }) })),
  )
  protected readonly previewData = computed(() => this.file()?.csv.rows.slice(0, PREVIEW_ROWS) ?? [])

  private readonly fallbackCategory = computed(() => {
    const categories = this.store.data().categories
    return categories.find((c) => c.key === 'other')?.id ?? categories[0]?.id ?? ''
  })
  protected readonly chosen = computed(() => this.review()?.candidates.filter((c) => this.selected().has(c.line)) ?? [])
  protected readonly chosenExpenses = computed(() => this.chosen().filter((c) => !this.isPayment(c)))
  private readonly chosenPayments = computed(() => this.chosen().filter((c) => this.isPayment(c)))
  protected readonly chosenTotal = computed(() => sum(this.chosen().map((c) => c.amountCents)))
  protected readonly expensesTotal = computed(() => sum(this.chosenExpenses().map((c) => c.amountCents)))
  protected readonly paymentRows = computed(() => {
    const matches = this.review()?.fixedMatches
    return this.chosenPayments().map((c) => ({ line: c.line, name: this.fixedName(matches?.get(c.line)?.fixedId ?? ''), amountCents: c.amountCents }))
  })
  protected readonly paymentsTotal = computed(() => sum(this.paymentRows().map((p) => p.amountCents)))
  protected readonly dateRange = computed<[string, string] | null>(() => {
    const dates = this.chosenExpenses()
      .map((c) => c.date)
      .sort()
    return dates.length ? [dates[0]!, dates.at(-1)!] : null
  })
  protected readonly byCategory = computed(() => {
    const totals = new Map<string, number>()
    for (const c of this.chosenExpenses()) {
      const id = this.categoryFor(c)
      totals.set(id, (totals.get(id) ?? 0) + c.amountCents)
    }
    const categories = this.store.data().categories
    return [...totals].sort((a, b) => b[1] - a[1]).map(([id, cents]) => ({ id, cents, name: this.i18n.categoryName(categories, id) }))
  })
  /** Categories the user changed in the preview; they are saved as classifier corrections. */
  private readonly corrections = computed(() => {
    const review = this.review()
    const overrides = this.overrides()
    if (!review) return []
    return this.chosenExpenses()
      .filter((c) => overrides[c.line] && overrides[c.line] !== review.predictions.get(c.line)?.categoryId)
      .map((c) => ({ description: c.description, categoryId: overrides[c.line]! }))
  })
  protected readonly learns = computed(() => this.corrections().length > 0)
  protected readonly allState = computed(() => {
    const total = this.review()?.candidates.length ?? 0
    const n = this.selected().size
    return n === total && total > 0 ? 'true' : n > 0 ? 'mixed' : 'false'
  })
  protected readonly counts = computed(() => {
    const r = this.review()
    if (!r) return []
    const items: [string, number][] = [
      ['new', r.candidates.filter((c) => c.duplicate === 'none' && !r.paidBefore.has(c.line)).length],
      ['duplicates', r.candidates.filter((c) => c.duplicate !== 'none' || r.paidBefore.has(c.line)).length],
      ['errors', r.errors.length],
      ['income', r.skippedIncome],
    ]
    if (r.fixedMatches.size) items.push(['fixed', r.fixedMatches.size])
    return items.map(([key, value]) => ({ key, value, label: this.i18n.t(`import:preview.${key}`) }))
  })

  protected categoryFor(c: ImportCandidate): string {
    return this.overrides()[c.line] ?? this.review()?.predictions.get(c.line)?.categoryId ?? this.fallbackCategory()
  }

  protected isPayment(c: ImportCandidate): boolean {
    return Boolean(this.review()?.fixedMatches.has(c.line) && this.asPayment().has(c.line))
  }

  protected isLow(c: ImportCandidate): boolean {
    const prediction = this.review()?.predictions.get(c.line)
    return !this.overrides()[c.line] && (!prediction || prediction.needsConfirmation)
  }

  protected fixedName(id: string): string {
    return this.store.data().fixed_expenses.find((x) => x.id === id)?.name ?? ''
  }

  protected problemText(p: FileProblem | 'type'): string {
    return this.i18n.t(`import:problems.${p}`)
  }

  protected reasonText(reason: ImportRowError['reason']): string {
    return this.i18n.t(`import:preview.reasons.${reason}`)
  }

  protected dateFormatLabel(format: DateFormat): string {
    return this.i18n.t(`import:dateFormats.${format}`)
  }

  protected roleLabel(role: 'date' | 'amount' | 'description'): string {
    return this.i18n.t(`import:mapping.${role}`)
  }

  protected roleOf(index: number, m: ColumnMapping): 'date' | 'amount' | 'description' | null {
    return index === m.date ? 'date' : index === m.amount ? 'amount' : m.description.includes(index) ? 'description' : null
  }

  protected onPick(event: Event): void {
    const input = event.target as HTMLInputElement
    void this.loadFile(input.files?.[0])
    input.value = ''
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault()
    this.dragging.set(false)
    void this.loadFile(event.dataTransfer?.files[0])
  }

  private async loadFile(input: File | undefined): Promise<void> {
    if (!input) return
    this.problem.set(null)
    this.file.set(null)
    if (!/\.(csv|txt)$/i.test(input.name) && input.type && !/csv|text\/plain/.test(input.type)) return this.problem.set('type')
    if (input.size > MAX_FILE_BYTES) return this.problem.set('tooLarge')
    this.reading.set(true)
    try {
      const { text, encoding } = decodeCsv(await input.arrayBuffer())
      const csv = parseCsv(text)
      const issue = checkParsed(text, csv)
      if (issue) return this.problem.set(issue)
      this.file.set({ name: input.name, encoding, csv })
      this.mapping.set(guessMapping(csv))
    } catch {
      this.problem.set('read')
    } finally {
      this.reading.set(false)
    }
  }

  protected setMap(patch: Partial<ColumnMapping>): void {
    this.mapping.update((m) => (m ? { ...m, ...patch } : m))
  }

  protected setDescription(slot: 0 | 1, value: string): void {
    this.mapping.update((m) => {
      if (!m) return m
      const description =
        slot === 0 ? [Number(value), ...m.description.slice(1, 2)] : [m.description[0] ?? 0, ...(value === '' ? [] : [Number(value)])]
      return { ...m, description }
    })
  }

  protected goToPreview(): void {
    const file = this.file()
    const mapping = this.mapping()
    if (!file || !mapping || checkMapping(mapping)) return
    const data = this.store.data()
    const today = this.store.today()
    const period = this.store.dashboard().period
    const classifier = this.classifier()
    const result = buildCandidates(file.csv, mapping, data.expenses)
    const predictions = new Map(result.candidates.map((c) => [c.line, classifier.classify(c.description)]))
    const paidBefore = alreadyPaidFixed(result.candidates, data.fixed_payments)
    const payday = data.profile?.payday ?? 1
    // Fixed payments still unpaid in the previous and the current period may be paid by rows of the statement.
    const unpaid = [periodFor(addDays(period.start, -1), payday), period].flatMap((p) =>
      dueItems(data.fixed_expenses, data.fixed_payments, p, today),
    )
    const fixedMatches = matchFixedRows(
      result.candidates.filter((c) => !paidBefore.has(c.line)),
      data.fixed_expenses,
      unpaid,
    )
    this.review.set({ ...result, predictions, fixedMatches, paidBefore })
    const selection = defaultSelection(result.candidates)
    for (const line of paidBefore.keys()) selection.delete(line)
    this.selected.set(selection)
    this.asPayment.set(new Set(fixedMatches.keys()))
    this.overrides.set({})
    this.showSelectionError.set(false)
    this.step.set(2)
  }

  protected toggle(line: number, on: boolean): void {
    this.selected.update((s) => toggled(s, line, on))
  }

  protected togglePayment(line: number, on: boolean): void {
    this.asPayment.update((s) => toggled(s, line, on))
  }

  protected toggleAll(): void {
    const candidates = this.review()?.candidates ?? []
    this.selected.set(this.allState() === 'true' ? new Set() : new Set(candidates.map((c) => c.line)))
  }

  protected override(line: number, categoryId: string): void {
    this.overrides.update((o) => ({ ...o, [line]: categoryId }))
  }

  protected toConfirm(): void {
    if (this.chosen().length) this.step.set(3)
    else this.showSelectionError.set(true)
  }

  protected async runImport(): Promise<void> {
    const review = this.review()
    if (!review || this.busy()) return
    this.busy.set(true)
    this.saveError.set(false)
    try {
      const data = this.store.data()
      const now = nowStamp()
      const options = { accountId: this.accountId() || null, mode: 'statement' as const }
      const rows = toExpenses(
        this.chosenExpenses(),
        this.selected(),
        (c) => this.categoryFor(c),
        newId,
        (c) => balanceLink(data.accounts, c.date, now, options),
      )
      const payments = this.chosenPayments().flatMap((c) => {
        const item = review.fixedMatches.get(c.line)
        return item ? [fixedPaymentRow(item, data.accounts, c.date, now, options)] : []
      })
      const corrections = this.corrections().map((c) => ({ id: newId(), ...c }))
      if (rows.length) await this.store.save('expenses', rows)
      if (payments.length) await this.store.save('fixed_payments', payments)
      if (corrections.length) await this.store.save('classifier_corrections', corrections)
      this.done.set({ expenses: rows.length, payments: payments.length })
    } catch {
      this.saveError.set(true)
    } finally {
      this.busy.set(false)
    }
  }

  protected restart(): void {
    this.step.set(0)
    this.file.set(null)
    this.mapping.set(null)
    this.review.set(null)
    this.done.set(null)
    this.problem.set(null)
  }
}

function toggled(set: ReadonlySet<number>, line: number, on: boolean): Set<number> {
  const next = new Set(set)
  if (on) next.add(line)
  else next.delete(line)
  return next
}
