import { allocateByWeights, sum, type Cents } from './money'
import { daysLeftInclusive, type IsoDate, type Period } from './period'
import type { Allocation } from './budget'
import type { Priority } from './types'

export type AlertLevel = 'none' | 'warning' | 'exhausted' | 'exceeded'

export interface CategoryPace {
  categoryId: string
  priority: Priority
  limitCents: Cents
  adjustedLimitCents: Cents
  spentCents: Cents
  remainingCents: Cents
  usedPct: number
  alert: AlertLevel
  dailyCents: Cents
  overspentCents: Cents
  originalOverspentCents: Cents
}

export interface Transfer {
  fromCategoryId: string
  toCategoryId: string
  cents: Cents
}

export interface PaceResult {
  daysLeft: number
  totalLimitCents: Cents
  totalSpentCents: Cents
  totalRemainingCents: Cents
  dailyCents: Cents
  weeklyCents: Cents
  uncoveredOverspendCents: Cents
  transfers: Transfer[]
  categories: CategoryPace[]
}

export interface Expense {
  categoryId: string
  amountCents: Cents
  date: IsoDate
}

export const WARNING_PCT = 80
const DONOR_TIERS: Priority[] = ['low', 'medium']

export function spentByCategory(expenses: readonly Expense[], period: Period): Map<string, Cents> {
  const spent = new Map<string, Cents>()
  for (const e of expenses) {
    if (e.date < period.start || e.date > period.end) continue
    spent.set(e.categoryId, (spent.get(e.categoryId) ?? 0) + e.amountCents)
  }
  return spent
}

export function usagePct(spent: Cents, limit: Cents, originalLimit: Cents = limit): number {
  if (limit <= 0) return spent > 0 || originalLimit > 0 ? 100 : 0
  return Math.round((spent * 100) / limit)
}

export function sortByUsage<T extends Pick<CategoryPace, 'spentCents' | 'usedPct' | 'overspentCents'>>(
  categories: readonly T[],
): T[] {
  return [...categories].sort(
    (a, b) => b.overspentCents - a.overspentCents || b.usedPct - a.usedPct || b.spentCents - a.spentCents,
  )
}

export function alertFor(spent: Cents, limit: Cents, originalLimit: Cents = limit): AlertLevel {
  if (spent > limit) return 'exceeded'
  if (spent === limit) return spent > 0 || originalLimit > 0 ? 'exhausted' : 'none'
  return spent * 100 >= limit * WARNING_PCT ? 'warning' : 'none'
}

export function rebalance(
  items: readonly { categoryId: string; priority: Priority; limitCents: Cents; spentCents: Cents }[],
): { adjusted: Map<string, Cents>; transfers: Transfer[]; uncovered: Cents } {
  const adjusted = new Map(items.map((i) => [i.categoryId, i.limitCents]))
  const transfers: Transfer[] = []
  const deficits = items
    .map((i) => ({ id: i.categoryId, need: Math.max(0, i.spentCents - i.limitCents) }))
    .filter((d) => d.need > 0)
  let need = sum(deficits.map((d) => d.need))
  if (need === 0) return { adjusted, transfers, uncovered: 0 }

  const received = new Map<string, Cents>()
  for (const tier of DONOR_TIERS) {
    if (need === 0) break
    const donors = items
      .filter((i) => i.priority === tier && i.limitCents > i.spentCents)
      .map((i) => ({ id: i.categoryId, free: i.limitCents - i.spentCents }))
    const pool = sum(donors.map((d) => d.free))
    if (pool === 0) continue
    const take = Math.min(need, pool)
    const fromEach = allocateByWeights(take, donors.map((d) => d.free))
    const openDeficits = deficits.map((d) => ({ id: d.id, open: d.need - (received.get(d.id) ?? 0) }))
    const toEach = allocateByWeights(take, openDeficits.map((d) => d.open))
    const supply = donors.map((d, i) => ({ id: d.id, left: fromEach[i]! }))
    openDeficits.forEach((d, i) => {
      let want = toEach[i]!
      for (const s of supply) {
        if (want === 0) break
        const moved = Math.min(want, s.left)
        if (moved === 0) continue
        s.left -= moved
        want -= moved
        transfers.push({ fromCategoryId: s.id, toCategoryId: d.id, cents: moved })
        adjusted.set(s.id, adjusted.get(s.id)! - moved)
        adjusted.set(d.id, adjusted.get(d.id)! + moved)
        received.set(d.id, (received.get(d.id) ?? 0) + moved)
      }
    })
    need -= take
  }
  return { adjusted, transfers, uncovered: need }
}

export function computePace(
  allocations: readonly Allocation[],
  priorities: ReadonlyMap<string, Priority>,
  expenses: readonly Expense[],
  period: Period,
  today: IsoDate,
): PaceResult {
  const spent = spentByCategory(expenses, period)
  const items = allocations.map((a) => ({
    categoryId: a.categoryId,
    priority: priorities.get(a.categoryId) ?? 'medium',
    limitCents: a.limitCents,
    spentCents: spent.get(a.categoryId) ?? 0,
  }))
  const { adjusted, transfers, uncovered } = rebalance(items)
  const daysLeft = daysLeftInclusive(today, period)

  const categories = items.map<CategoryPace>((i) => {
    const adjustedLimitCents = adjusted.get(i.categoryId)!
    const remainingCents = Math.max(0, adjustedLimitCents - i.spentCents)
    return {
      ...i,
      adjustedLimitCents,
      remainingCents,
      usedPct: usagePct(i.spentCents, adjustedLimitCents, i.limitCents),
      alert: alertFor(i.spentCents, adjustedLimitCents, i.limitCents),
      dailyCents: daysLeft > 0 ? Math.floor(remainingCents / daysLeft) : 0,
      overspentCents: Math.max(0, i.spentCents - adjustedLimitCents),
      originalOverspentCents: Math.max(0, i.spentCents - i.limitCents),
    }
  })

  const totalLimitCents = sum(items.map((i) => i.limitCents))
  const totalSpentCents = sum(items.map((i) => i.spentCents))
  const totalRemainingCents = Math.max(0, totalLimitCents - totalSpentCents)
  const dailyCents = daysLeft > 0 ? Math.floor(totalRemainingCents / daysLeft) : 0
  const weeklyCents = daysLeft > 0 ? Math.floor((totalRemainingCents * Math.min(7, daysLeft)) / daysLeft) : 0

  return {
    daysLeft,
    totalLimitCents,
    totalSpentCents,
    totalRemainingCents,
    dailyCents,
    weeklyCents,
    uncoveredOverspendCents: uncovered,
    transfers,
    categories,
  }
}

export type AffordVerdict = 'yes' | 'tight' | 'no'

export interface AffordResult {
  verdict: AffordVerdict
  remainingAfterCents: Cents
  dailyAfterCents: Cents
}

export function canAfford(pace: PaceResult, amountCents: Cents, categoryId?: string): AffordResult {
  const pool = categoryId
    ? (pace.categories.find((c) => c.categoryId === categoryId)?.remainingCents ?? 0)
    : pace.totalRemainingCents
  const remainingAfterCents = pool - amountCents
  const totalAfter = pace.totalRemainingCents - amountCents
  const dailyAfterCents = pace.daysLeft > 0 ? Math.floor(Math.max(0, totalAfter) / pace.daysLeft) : 0
  let verdict: AffordVerdict = 'yes'
  if (remainingAfterCents < 0 || totalAfter < 0) verdict = 'no'
  else if (amountCents > pace.dailyCents * Math.min(7, Math.max(1, pace.daysLeft))) verdict = 'tight'
  return { verdict, remainingAfterCents, dailyAfterCents }
}

export function periodCarryover(totalLimitCents: Cents, totalSpentCents: Cents): Cents {
  return Math.max(0, totalLimitCents - totalSpentCents)
}
