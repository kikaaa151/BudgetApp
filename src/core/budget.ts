import { allocateByWeights, percentOf, sum, type Cents } from './money'
import {
  MAX_SAVINGS_PCT,
  MIN_SAVINGS_PCT,
  PRIORITY_FACTOR,
  type BudgetInput,
  type CategoryConfig,
  type FixedExpense,
  type IncomeSource,
} from './types'

export type BudgetStatus = 'ok' | 'reduced_savings' | 'below_minimums' | 'deficit'

export type Suggestion =
  | { kind: 'lower_savings'; pct: number }
  | { kind: 'reduce_minimums'; cents: Cents }
  | { kind: 'reduce_fixed'; cents: Cents }
  | { kind: 'increase_income'; cents: Cents }

export interface Allocation {
  categoryId: string
  limitCents: Cents
}

export interface BudgetResult {
  status: BudgetStatus
  incomeCents: Cents
  fixedCents: Cents
  availableCents: Cents
  requestedSavingsPct: number
  savingsPct: number
  maxSavingsPct: number
  savingsCents: Cents
  spendableCents: Cents
  minimumsCents: Cents
  shortfallCents: Cents
  allocations: Allocation[]
  suggestions: Suggestion[]
}

export function monthlyIncome(incomes: readonly IncomeSource[]): Cents {
  return sum(incomes.map((i) => (i.frequency === 'yearly' ? Math.floor(i.amountCents / 12) : i.amountCents)))
}

export function monthlyFixed(fixed: readonly FixedExpense[]): Cents {
  return sum(fixed.map((f) => (f.frequency === 'yearly' ? Math.ceil(f.amountCents / 12) : f.amountCents)))
}

export function clampPct(pct: number): number {
  if (!Number.isFinite(pct)) return MIN_SAVINGS_PCT
  return Math.min(MAX_SAVINGS_PCT, Math.max(MIN_SAVINGS_PCT, Math.round(pct)))
}

function validate(input: BudgetInput): void {
  const amounts = [
    ...input.incomes.map((i) => i.amountCents),
    ...input.fixed.map((f) => f.amountCents),
    ...input.categories.map((c) => c.minCents),
  ]
  for (const a of amounts) {
    if (!Number.isSafeInteger(a) || a < 0) throw new RangeError(`Invalid amount: ${a}`)
  }
  for (const c of input.categories) {
    if (!Number.isFinite(c.baseShare) || c.baseShare < 0) throw new RangeError(`Invalid share: ${c.baseShare}`)
  }
}

function maxFeasiblePct(income: Cents, available: Cents, minimums: Cents): number {
  for (let p = MAX_SAVINGS_PCT; p > MIN_SAVINGS_PCT; p--) {
    if (available - percentOf(income, p) >= minimums) return p
  }
  return MIN_SAVINGS_PCT
}

function incomeNeeded(income: Cents, fixed: Cents, minimums: Cents, pct: number): Cents {
  const fits = (extra: Cents) => income + extra - fixed - percentOf(income + extra, pct) >= minimums
  if (fits(0)) return 0
  const missing = minimums - (income - fixed - percentOf(income, pct))
  let x = Math.ceil((missing * 100) / (100 - pct))
  while (x > 0 && fits(x - 1)) x--
  while (!fits(x)) x++
  return x
}

export function distribute(spendable: Cents, categories: readonly CategoryConfig[]): Allocation[] {
  const minimums = sum(categories.map((c) => c.minCents))
  if (spendable < minimums) {
    const scaled = allocateByWeights(spendable, categories.map((c) => c.minCents))
    return categories.map((c, i) => ({ categoryId: c.id, limitCents: scaled[i]! }))
  }
  const raw = categories.map((c) => PRIORITY_FACTOR[c.priority] * c.baseShare)
  const weights = raw.every((w) => w === 0) ? categories.map((c) => PRIORITY_FACTOR[c.priority]) : raw
  const pinned = new Set<number>()
  let limits: Cents[] = []
  for (;;) {
    const pool = spendable - sum([...pinned].map((i) => categories[i]!.minCents))
    const shares = allocateByWeights(pool, weights.map((w, i) => (pinned.has(i) ? 0 : w)))
    limits = categories.map((c, i) => (pinned.has(i) ? c.minCents : shares[i]!))
    const below = categories.findIndex((c, i) => !pinned.has(i) && limits[i]! < c.minCents)
    if (below < 0) break
    categories.forEach((c, i) => {
      if (!pinned.has(i) && limits[i]! < c.minCents) pinned.add(i)
    })
  }
  if (sum(limits) < spendable) {
    const free = categories.map((_, i) => (pinned.has(i) ? 0 : 1))
    const rest = allocateByWeights(spendable - sum(limits), free.some(Boolean) ? free : categories.map(() => 1))
    limits = limits.map((l, i) => l + rest[i]!)
  }
  return categories.map((c, i) => ({ categoryId: c.id, limitCents: limits[i]! }))
}

export function computeBudget(input: BudgetInput): BudgetResult {
  validate(input)
  const requestedSavingsPct = clampPct(input.savingsPct)
  const incomeCents = monthlyIncome(input.incomes)
  const fixedCents = monthlyFixed(input.fixed)
  const minimumsCents = sum(input.categories.map((c) => c.minCents))
  const base = { incomeCents, fixedCents, requestedSavingsPct, minimumsCents }

  if (incomeCents - fixedCents <= 0) {
    const gap = fixedCents - incomeCents
    return {
      ...base,
      status: 'deficit',
      availableCents: 0,
      savingsPct: 0,
      maxSavingsPct: 0,
      savingsCents: 0,
      spendableCents: 0,
      shortfallCents: gap + minimumsCents,
      allocations: input.categories.map((c) => ({ categoryId: c.id, limitCents: 0 })),
      suggestions: [
        { kind: 'reduce_fixed', cents: gap + minimumsCents },
        { kind: 'increase_income', cents: gap + minimumsCents },
      ],
    }
  }

  const availableCents = incomeCents - fixedCents
  const maxSavingsPct = maxFeasiblePct(incomeCents, availableCents, minimumsCents)
  const savingsPct = Math.min(requestedSavingsPct, maxSavingsPct)
  const savingsCents = percentOf(incomeCents, savingsPct)
  const spendableCents = availableCents - savingsCents
  const allocations = distribute(spendableCents, input.categories)

  const suggestions: Suggestion[] = []
  let status: BudgetStatus = 'ok'
  let shortfallCents = 0

  if (spendableCents < minimumsCents) {
    status = 'below_minimums'
    shortfallCents = minimumsCents - spendableCents
    suggestions.push(
      { kind: 'reduce_minimums', cents: shortfallCents },
      { kind: 'reduce_fixed', cents: shortfallCents },
      { kind: 'increase_income', cents: shortfallCents },
    )
  } else if (savingsPct < requestedSavingsPct) {
    status = 'reduced_savings'
    const requestedSpendable = availableCents - percentOf(incomeCents, requestedSavingsPct)
    shortfallCents = minimumsCents - requestedSpendable
    suggestions.push({ kind: 'lower_savings', pct: maxSavingsPct })
    if (shortfallCents <= minimumsCents) suggestions.push({ kind: 'reduce_minimums', cents: shortfallCents })
    suggestions.push(
      { kind: 'reduce_fixed', cents: shortfallCents },
      { kind: 'increase_income', cents: incomeNeeded(incomeCents, fixedCents, minimumsCents, requestedSavingsPct) },
    )
  }

  return {
    ...base,
    status,
    availableCents,
    savingsPct,
    maxSavingsPct,
    savingsCents,
    spendableCents,
    shortfallCents,
    allocations,
    suggestions,
  }
}
