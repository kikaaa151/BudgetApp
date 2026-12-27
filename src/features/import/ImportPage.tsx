import { ArrowLeft, FileUp } from 'lucide-react'
import { useMemo, useState, type ChangeEvent, type DragEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { Classification } from '../../ai/classifier'
import { dueItems, type DueItem } from '../../core/cash'
import { sum } from '../../core/money'
import { addDays, periodFor } from '../../core/period'
import { balanceLink, defaultAccount, spendableAccounts } from '../../data/accounts'
import { fixedPaymentRow } from '../../data/payments'
import { useDashboard, useData } from '../../data/store'
import type { FixedPaymentRow } from '../../data/types'
import {
  buildCandidates,
  guessMapping,
  parseCsv,
  type ColumnMapping,
  type DateFormat,
  type ImportCandidate,
  type ImportRowError,
  type ParsedCsv,
  type SignMode,
} from '../../import/csv'
import { useCategoryName } from '../../lib/categories'
import { useFormat } from '../../lib/format'
import { newId, nowStamp } from '../../lib/id'
import { Button, buttonClass } from '../../ui/Button'
import { SelectField } from '../../ui/Field'
import { PageTitle, StatusNote } from '../../ui/primitives'
import { useCategoryClassifier, useCategoryOptions } from '../expenses/useExpenseTools'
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
const SELECT =
  'min-h-11 w-full rounded-sm border bg-surface px-3 py-2 text-base text-text disabled:opacity-60'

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

function Actions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">{children}</div>
}

export default function ImportPage() {
  const { t } = useTranslation('import')
  const { data, save, today } = useData()
  const { period } = useDashboard()
  const f = useFormat()
  const categoryName = useCategoryName()
  const categoryOptions = useCategoryOptions()
  const classifier = useCategoryClassifier()

  const [step, setStep] = useState(0)
  const [file, setFile] = useState<LoadedFile | null>(null)
  const [problem, setProblem] = useState<FileProblem | 'type' | null>(null)
  const [reading, setReading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [mapping, setMapping] = useState<ColumnMapping | null>(null)
  const [review, setReview] = useState<Review | null>(null)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [overrides, setOverrides] = useState<Record<number, string>>({})
  const [showSelectionError, setShowSelectionError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [doneCount, setDoneCount] = useState<{ expenses: number; payments: number } | null>(null)
  const [asPayment, setAsPayment] = useState<Set<number>>(new Set())
  const [accountId, setAccountId] = useState(() => defaultAccount(data.accounts)?.id ?? '')

  const fallbackCategory = data.categories.find((c) => c.key === 'other')?.id ?? data.categories[0]?.id ?? ''
  const categoryFor = (c: ImportCandidate) => overrides[c.line] ?? review?.predictions.get(c.line)?.categoryId ?? fallbackCategory
  const chosen = useMemo(() => (review ? review.candidates.filter((c) => selected.has(c.line)) : []), [review, selected])
  const isPayment = (c: ImportCandidate) => Boolean(review?.fixedMatches.has(c.line) && asPayment.has(c.line))
  const chosenPayments = chosen.filter(isPayment)
  const chosenExpenses = chosen.filter((c) => !isPayment(c))
  const chosenTotal = sum(chosen.map((c) => c.amountCents))
  const fixedName = (id: string) => data.fixed_expenses.find((x) => x.id === id)?.name ?? ''

  async function loadFile(input: File | undefined) {
    if (!input) return
    setProblem(null)
    setFile(null)
    if (!/\.(csv|txt)$/i.test(input.name) && input.type && !/csv|text\/plain/.test(input.type)) return setProblem('type')
    if (input.size > MAX_FILE_BYTES) return setProblem('tooLarge')
    setReading(true)
    try {
      const { text, encoding } = decodeCsv(await input.arrayBuffer())
      const csv = parseCsv(text)
      const issue = checkParsed(text, csv)
      if (issue) return setProblem(issue)
      setFile({ name: input.name, encoding, csv })
      setMapping(guessMapping(csv))
    } catch {
      setProblem('read')
    } finally {
      setReading(false)
    }
  }

  function goToPreview() {
    if (!file || !mapping || checkMapping(mapping)) return
    const result = buildCandidates(file.csv, mapping, data.expenses)
    const predictions = new Map(result.candidates.map((c) => [c.line, classifier.classify(c.description)]))
    const paidBefore = alreadyPaidFixed(result.candidates, data.fixed_payments)
    const payday = data.profile?.payday ?? 1
    const unpaid = [periodFor(addDays(period.start, -1), payday), period].flatMap((p) =>
      dueItems(data.fixed_expenses, data.fixed_payments, p, today),
    )
    const fixedMatches = matchFixedRows(
      result.candidates.filter((c) => !paidBefore.has(c.line)),
      data.fixed_expenses,
      unpaid,
    )
    setReview({ ...result, predictions, fixedMatches, paidBefore })
    const selection = defaultSelection(result.candidates)
    for (const line of paidBefore.keys()) selection.delete(line)
    setSelected(selection)
    setAsPayment(new Set(fixedMatches.keys()))
    setOverrides({})
    setShowSelectionError(false)
    setStep(2)
  }

  async function runImport() {
    if (!review) return
    setBusy(true)
    setSaveError(false)
    try {
      const now = nowStamp()
      const options = { accountId: accountId || null, mode: 'statement' as const }
      const rows = toExpenses(
        chosenExpenses,
        selected,
        categoryFor,
        newId,
        (c) => balanceLink(data.accounts, c.date, now, options),
      )
      const payments = chosenPayments.map((c) => fixedPaymentRow(review.fixedMatches.get(c.line)!, data.accounts, c.date, now, options))
      if (rows.length) await save('expenses', rows)
      if (payments.length) await save('fixed_payments', payments)
      const corrections = chosenExpenses
        .filter((c) => overrides[c.line] && overrides[c.line] !== review.predictions.get(c.line)?.categoryId)
        .map((c) => ({ id: newId(), description: c.description, categoryId: overrides[c.line]! }))
      if (corrections.length) await save('classifier_corrections', corrections)
      setDoneCount({ expenses: rows.length, payments: payments.length })
    } catch {
      setSaveError(true)
    } finally {
      setBusy(false)
    }
  }

  function restart() {
    setStep(0)
    setFile(null)
    setMapping(null)
    setReview(null)
    setDoneCount(null)
    setProblem(null)
  }

  const columnOptions = (file?.csv.headers ?? []).map((h, i) => ({ value: String(i), label: h || t('mapping.column', { n: i + 1 }) }))
  const mappingProblem = mapping ? checkMapping(mapping) : null
  const setMap = (patch: Partial<ColumnMapping>) => setMapping((m) => (m ? { ...m, ...patch } : m))

  const header = (
    <>
      <Link
        to="/expenses"
        className="-mb-2 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('back')}
      </Link>
      <PageTitle>{t('title')}</PageTitle>
    </>
  )

  if (doneCount !== null) {
    return (
      <div className="max-w-[720px]">
        {header}
        <div className="border-t border-line py-6" role="status">
          <StatusNote tone="ok">
            <span className="text-base font-medium text-text">
              {doneCount.expenses || !doneCount.payments
                ? t('done.title', { count: doneCount.expenses })
                : t('done.paymentsOnly', { count: doneCount.payments })}
            </span>
          </StatusNote>
          {doneCount.expenses && doneCount.payments ? (
            <p className="mt-1 text-sm">{t('done.payments', { count: doneCount.payments })}</p>
          ) : null}
          <p className="mt-1 text-sm text-muted">{t('done.hint')}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/expenses" className={buttonClass('primary')}>
              {t('done.show')}
            </Link>
            <Button onClick={restart}>{t('done.another')}</Button>
          </div>
        </div>
      </div>
    )
  }

  const stepKey = STEPS[step]!

  return (
    <div className={step === 2 ? '' : 'max-w-[720px]'}>
      {header}
      <div className="border-t border-line pt-4 pb-2">
        <p className="text-sm text-muted">{t('step', { n: step + 1, total: STEPS.length })}</p>
        <h2 className="text-base font-semibold">{t(`steps.${stepKey}`)}</h2>
      </div>

      {step === 0 ? (
        <div className="grid gap-4 pb-6">
          <p className="text-sm text-muted">{t('file.intro')}</p>
          <div
            onDragOver={(e: DragEvent) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e: DragEvent) => {
              e.preventDefault()
              setDragging(false)
              void loadFile(e.dataTransfer.files[0])
            }}
            className={`grid justify-items-start gap-3 rounded-lg border border-dashed p-4 lg:p-6 ${dragging ? 'border-accent bg-accent-soft' : 'border-line-strong'}`}
          >
            <span className="group relative inline-flex has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent rounded-sm">
              <span aria-hidden className={`${buttonClass('secondary')} pointer-events-none`}>
                <FileUp className="size-5" />
                {t('file.choose')}
              </span>
              <input
                id="csv-file"
                type="file"
                accept=".csv,text/csv"
                aria-label={t('file.choose')}
                aria-describedby="csv-file-hint"
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  void loadFile(e.target.files?.[0])
                  e.target.value = ''
                }}
                className="absolute inset-0 size-full cursor-pointer opacity-0 focus-visible:outline-none"
              />
            </span>
            <p id="csv-file-hint" className="text-sm text-muted">
              {dragging ? t('file.dropActive') : t('file.drop')}
            </p>
          </div>
          <div aria-live="polite" className="grid gap-1">
            {reading ? <p className="text-sm text-muted">{t('file.reading')}</p> : null}
            {problem ? (
              <div role="alert">
                <StatusNote tone="danger">{t(`problems.${problem}`)}</StatusNote>
              </div>
            ) : null}
            {file ? (
              <>
                <StatusNote tone="ok">{t('file.chosen', { name: file.name, count: file.csv.rows.length })}</StatusNote>
                {file.encoding === 'windows-1250' ? <StatusNote tone="info">{t('file.encoding')}</StatusNote> : null}
              </>
            ) : null}
          </div>
          <Actions>
            <span />
            <Button variant="primary" disabled={!file || reading} onClick={() => setStep(1)}>
              {t('common:actions.next')}
            </Button>
          </Actions>
        </div>
      ) : null}

      {step === 1 && file && mapping ? (
        <div className="grid gap-4 pb-6">
          <p className="text-sm text-muted">{t('mapping.intro')}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label={t('mapping.date')}
              value={String(mapping.date)}
              options={columnOptions}
              onChange={(e) => setMap({ date: Number(e.target.value) })}
              error={mappingProblem === 'sameColumn' ? t('mapping.sameColumn') : null}
            />
            <SelectField
              label={t('mapping.dateFormat')}
              value={mapping.dateFormat}
              options={DATE_FORMATS.map((d) => ({ value: d, label: t(`dateFormats.${d}`) }))}
              onChange={(e) => setMap({ dateFormat: e.target.value as DateFormat })}
            />
            <SelectField
              label={t('mapping.amount')}
              value={String(mapping.amount)}
              options={columnOptions}
              onChange={(e) => setMap({ amount: Number(e.target.value) })}
            />
            <SelectField
              label={t('mapping.sign')}
              value={mapping.signMode}
              options={[
                { value: 'negative_is_expense', label: t('mapping.signNegative') },
                { value: 'all_expenses', label: t('mapping.signAll') },
              ]}
              onChange={(e) => setMap({ signMode: e.target.value as SignMode })}
            />
            <SelectField
              label={t('mapping.description')}
              value={String(mapping.description[0] ?? '')}
              options={columnOptions}
              onChange={(e) => setMap({ description: [Number(e.target.value), ...mapping.description.slice(1, 2)] })}
              error={mappingProblem === 'noDescription' ? t('mapping.noDescription') : null}
            />
            <SelectField
              label={t('mapping.description2')}
              value={mapping.description[1] === undefined ? '' : String(mapping.description[1])}
              options={[{ value: '', label: t('mapping.none') }, ...columnOptions]}
              onChange={(e) =>
                setMap({ description: [mapping.description[0] ?? 0, ...(e.target.value === '' ? [] : [Number(e.target.value)])] })
              }
            />
          </div>
          <div className="grid gap-2">
            <h3 className="text-sm font-medium">{t('mapping.preview')}</h3>
            <div className="overflow-x-auto rounded-sm border border-line" tabIndex={0} role="region" aria-label={t('mapping.previewLabel', { count: PREVIEW_ROWS })}>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-line">
                    {file.csv.headers.map((h, i) => {
                      const role =
                        i === mapping.date ? 'date' : i === mapping.amount ? 'amount' : mapping.description.includes(i) ? 'description' : null
                      return (
                        <th key={i} scope="col" className={`px-3 py-2 align-bottom font-medium whitespace-nowrap ${role ? 'bg-accent-soft' : ''}`}>
                          {role ? <span className="block text-xs text-muted">{t(`mapping.${role}`)}</span> : null}
                          {h || t('mapping.column', { n: i + 1 })}
                        </th>
                      )
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {file.csv.rows.slice(0, PREVIEW_ROWS).map((row, r) => (
                    <tr key={r}>
                      {file.csv.headers.map((_, i) => (
                        <td key={i} className="max-w-64 truncate px-3 py-2 whitespace-nowrap">
                          {row[i] ?? ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Actions>
            <Button onClick={() => setStep(0)}>{t('common:actions.back')}</Button>
            <Button variant="primary" disabled={Boolean(mappingProblem)} onClick={goToPreview}>
              {t('common:actions.next')}
            </Button>
          </Actions>
        </div>
      ) : null}

      {step === 2 && review ? (
        <div className="grid gap-4 pb-6">
          <p className="max-w-[60ch] text-sm text-muted">{t('preview.intro')}</p>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 border-y border-line py-3 text-sm sm:grid-cols-4">
            {[
              ['new', review.candidates.filter((c) => c.duplicate === 'none' && !review.paidBefore.has(c.line)).length],
              ['duplicates', review.candidates.filter((c) => c.duplicate !== 'none' || review.paidBefore.has(c.line)).length],
              ['errors', review.errors.length],
              ['income', review.skippedIncome],
              ...(review.fixedMatches.size ? [['fixed', review.fixedMatches.size] as const] : []),
            ].map(([key, value]) => (
              <div key={key} className="flex items-baseline justify-between gap-2 sm:block">
                <dt className="text-muted">{t(`preview.${key}`)}</dt>
                <dd className="text-base font-semibold num">{value}</dd>
              </div>
            ))}
          </dl>

          {review.errors.length ? (
            <div className="grid gap-1">
              <h3 className="text-sm font-medium">{t('preview.errorsTitle')}</h3>
              <ul className="grid gap-1">
                {review.errors.map((e) => (
                  <li key={e.line}>
                    <StatusNote tone="warning">{t('preview.errorLine', { line: e.line, reason: t(`preview.reasons.${e.reason}`) })}</StatusNote>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {review.candidates.length === 0 ? (
            <StatusNote tone="danger">{t('preview.noCandidates')}</StatusNote>
          ) : (
            <div>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-line text-sm font-medium">
                <span className="flex size-11 items-center justify-center">
                  <input
                    type="checkbox"
                    className="size-5 accent-[var(--c-accent)]"
                    checked={selected.size === review.candidates.length}
                    ref={(el) => {
                      if (el) el.indeterminate = selected.size > 0 && selected.size < review.candidates.length
                    }}
                    onChange={(e) => setSelected(e.target.checked ? new Set(review.candidates.map((c) => c.line)) : new Set())}
                  />
                </span>
                {t('preview.selectAll')}
              </label>
              <ul className="divide-y divide-line border-b border-line" aria-label={t('preview.listLabel')}>
                {review.candidates.map((c) => {
                  const prediction = review.predictions.get(c.line)
                  const low = !overrides[c.line] && (!prediction || prediction.needsConfirmation)
                  const checked = selected.has(c.line)
                  const match = review.fixedMatches.get(c.line)
                  return (
                    <li
                      key={c.line}
                      className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 py-2 lg:grid-cols-[44px_minmax(0,1fr)_240px_112px] lg:items-center"
                    >
                      <label className="row-span-2 flex size-11 cursor-pointer items-center justify-center lg:row-span-1">
                        <input
                          type="checkbox"
                          className="size-5 accent-[var(--c-accent)]"
                          checked={checked}
                          aria-label={t('preview.include', { name: c.description })}
                          onChange={(e) =>
                            setSelected((s) => {
                              const next = new Set(s)
                              if (e.target.checked) next.add(c.line)
                              else next.delete(c.line)
                              return next
                            })
                          }
                        />
                      </label>
                      <div className="min-w-0 pt-2.5 lg:pt-0">
                        <p className="truncate text-sm font-medium lg:whitespace-normal" title={c.description}>
                          {c.description}
                        </p>
                        <p className="text-sm text-muted num">
                          {f.date(c.date)} · {t('preview.line', { line: c.line })}
                        </p>
                        {c.duplicate === 'imported' ? (
                          <StatusNote tone="info">{t('preview.imported')}</StatusNote>
                        ) : c.duplicate === 'possible' ? (
                          <StatusNote tone="warning">{t('preview.possible')}</StatusNote>
                        ) : null}
                        {review.paidBefore.has(c.line) ? (
                          <StatusNote tone="warning">
                            {t('preview.alreadyPaid', { name: fixedName(review.paidBefore.get(c.line)!.fixedId) })}
                          </StatusNote>
                        ) : null}
                        {low && checked && !isPayment(c) ? <StatusNote tone="warning">{t('preview.lowConfidence')}</StatusNote> : null}
                      </div>
                      <p className="pt-2.5 text-right text-sm font-medium num lg:col-start-4 lg:row-start-1 lg:pt-0">{f.money(c.amountCents)}</p>
                      {match ? (
                        <label
                          className="col-span-2 col-start-2 flex min-h-11 cursor-pointer items-center gap-3 text-sm lg:col-span-1 lg:col-start-3 lg:row-start-1"
                        >
                          <input
                            type="checkbox"
                            className="size-5 shrink-0 accent-[var(--c-accent)]"
                            checked={asPayment.has(c.line)}
                            onChange={(e) =>
                              setAsPayment((s) => {
                                const next = new Set(s)
                                if (e.target.checked) next.add(c.line)
                                else next.delete(c.line)
                                return next
                              })
                            }
                          />
                          <span>{t('preview.fixedPayment', { name: fixedName(match.fixedId) })}</span>
                        </label>
                      ) : null}
                      {!isPayment(c) ? (
                        <select
                          aria-label={t('preview.categoryFor', { name: c.description })}
                          value={categoryFor(c)}
                          onChange={(e) => setOverrides((o) => ({ ...o, [c.line]: e.target.value }))}
                          className={`${SELECT} col-span-2 col-start-2 lg:col-span-1 lg:col-start-3 ${match ? '' : 'lg:row-start-1'} ${low && checked ? 'border-warn' : 'border-line-strong'}`}
                        >
                          {categoryOptions.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
          <p className="text-sm font-medium num" aria-live="polite">
            {t('preview.selected', { count: chosen.length, amount: f.money(chosenTotal) })}
          </p>
          {showSelectionError && chosen.length === 0 ? (
            <div role="alert">
              <StatusNote tone="danger">{t('preview.nothingSelected')}</StatusNote>
            </div>
          ) : null}
          <Actions>
            <Button onClick={() => setStep(1)}>{t('common:actions.back')}</Button>
            <Button
              variant="primary"
              disabled={review.candidates.length === 0}
              onClick={() => (chosen.length ? setStep(3) : setShowSelectionError(true))}
            >
              {t('common:actions.next')}
            </Button>
          </Actions>
        </div>
      ) : null}

      {step === 3 && review ? (
        <ConfirmStep
          expenses={chosenExpenses}
          payments={chosenPayments.map((c) => ({ line: c.line, name: fixedName(review.fixedMatches.get(c.line)!.fixedId), amountCents: c.amountCents }))}
          categoryFor={categoryFor}
          categoryName={categoryName}
          learns={chosenExpenses.some((c) => overrides[c.line] && overrides[c.line] !== review.predictions.get(c.line)?.categoryId)}
          account={
            spendableAccounts(data.accounts).length > 1 ? (
              <SelectField
                label={t('confirm.account')}
                value={accountId}
                options={spendableAccounts(data.accounts).map((a) => ({ value: a.id, label: a.name }))}
                onChange={(e) => setAccountId(e.target.value)}
              />
            ) : null
          }
          busy={busy}
          saveError={saveError}
          onBack={() => setStep(2)}
          onConfirm={() => void runImport()}
        />
      ) : null}
    </div>
  )
}

interface ConfirmStepProps {
  expenses: ImportCandidate[]
  payments: { line: number; name: string; amountCents: number }[]
  categoryFor: (c: ImportCandidate) => string
  categoryName: (id: string) => string
  learns: boolean
  account: ReactNode
  busy: boolean
  saveError: boolean
  onBack: () => void
  onConfirm: () => void
}

function ConfirmStep({ expenses, payments, categoryFor, categoryName, learns, account, busy, saveError, onBack, onConfirm }: ConfirmStepProps) {
  const { t } = useTranslation('import')
  const f = useFormat()
  const dates = [...expenses.map((c) => c.date)].sort()
  const byCategory = new Map<string, number>()
  for (const c of expenses) {
    const id = categoryFor(c)
    byCategory.set(id, (byCategory.get(id) ?? 0) + c.amountCents)
  }
  const rows = [...byCategory].sort((a, b) => b[1] - a[1])
  const total = sum(expenses.map((c) => c.amountCents))
  const paymentsTotal = sum(payments.map((p) => p.amountCents))
  return (
    <div className="grid gap-4 pb-6">
      <div>
        {expenses.length ? <p className="font-medium">{t('confirm.intro', { count: expenses.length, amount: f.money(total) })}</p> : null}
        {payments.length ? (
          <p className="font-medium">{t('confirm.payments', { count: payments.length, amount: f.money(paymentsTotal) })}</p>
        ) : null}
        {dates.length ? (
          <p className="text-sm text-muted num">{t('confirm.range', { from: f.date(dates[0]!), to: f.date(dates.at(-1)!) })}</p>
        ) : null}
      </div>
      {rows.length ? (
        <div>
          <h3 className="text-sm font-medium">{t('confirm.byCategory')}</h3>
          <dl className="mt-1 grid grid-cols-[1fr_auto] divide-y divide-line border-y border-line text-sm">
            {rows.map(([id, cents]) => (
              <div key={id} className="col-span-2 grid grid-cols-subgrid py-2">
                <dt>{categoryName(id)}</dt>
                <dd className="pl-3 text-right num">{f.money(cents)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      {payments.length ? (
        <div>
          <h3 className="text-sm font-medium">{t('confirm.paymentsTitle')}</h3>
          <dl className="mt-1 grid grid-cols-[1fr_auto] divide-y divide-line border-y border-line text-sm">
            {payments.map((p) => (
              <div key={p.line} className="col-span-2 grid grid-cols-subgrid py-2">
                <dt>{p.name}</dt>
                <dd className="pl-3 text-right num">{f.money(p.amountCents)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      {account}
      {learns ? <StatusNote tone="info">{t('confirm.learn')}</StatusNote> : null}
      {saveError ? (
        <div role="alert">
          <StatusNote tone="danger">{t('common:states.saveError')}</StatusNote>
        </div>
      ) : null}
      <Actions>
        <Button onClick={onBack} disabled={busy}>
          {t('common:actions.back')}
        </Button>
        <Button variant="primary" loading={busy} onClick={onConfirm}>
          {busy ? t('common:states.saving') : t('confirm.submit', { count: expenses.length + payments.length })}
        </Button>
      </Actions>
    </div>
  )
}
