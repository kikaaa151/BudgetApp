import { writeFileSync } from 'node:fs'
import { buildDemoData } from '../src/data/demo'
import { buildDashboard } from '../src/data/selectors'

const today = process.argv[2] ?? '2026-12-27'
const data = buildDemoData(today)
const d = buildDashboard(data, today)
const name = (id: string) => data.categories.find((c) => c.id === id)!.name
const goal = (id: string) => data.goals.find((g) => g.id === id)!

const out = {
  today,
  period: d.period,
  daysLeft: d.pace.daysLeft,
  dailyCents: d.pace.dailyCents,
  remainingCents: d.pace.totalRemainingCents,
  spentCents: d.pace.totalSpentCents,
  budget: {
    incomeCents: d.budget.incomeCents,
    fixedCents: d.budget.fixedCents,
    savingsCents: d.budget.savingsCents,
    savingsPct: d.budget.savingsPct,
    spendableCents: d.budget.spendableCents,
  },
  categories: d.categoriesByUsage.map((c) => ({
    name: name(c.categoryId),
    limitCents: c.limitCents,
    adjustedLimitCents: c.adjustedLimitCents,
    spentCents: c.spentCents,
    usedPct: c.usedPct,
    alert: c.alert,
    originalOverspentCents: c.originalOverspentCents,
    receivedFrom: d.pace.transfers.filter((t) => t.toCategoryId === c.categoryId).map((t) => ({ name: name(t.fromCategoryId), cents: t.cents })),
    gaveTo: d.pace.transfers.filter((t) => t.fromCategoryId === c.categoryId).map((t) => ({ name: name(t.toCategoryId), cents: t.cents })),
  })),
  savings: d.savings.allocations.map((a) => {
    const g = goal(a.goalId)
    return { name: g.name, kind: g.kind, cents: a.cents, requiredCents: a.requiredCents, targetCents: g.targetCents, savedCents: g.savedCents, targetDate: g.targetDate }
  }),
  unassignedCents: d.savings.unassignedCents,
  trend: d.trend.map((t) => ({ start: t.period.start, end: t.period.end, spentCents: t.spentCents })),
  trendAverageCents: d.trendAverageCents,
  recent: d.recent.map((e) => ({ date: e.spentOn, description: e.description, category: name(e.categoryId), amountCents: e.amountCents })),
}

writeFileSync('docs/design/mockup-data.js', `window.MOCK = ${JSON.stringify(out, null, 2)}\n`)
console.log('ok', out.categories.length, 'categories')
