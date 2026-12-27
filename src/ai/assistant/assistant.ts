import type { BudgetResult } from '../../core/budget'
import type { Cents } from '../../core/money'
import { canAfford, type PaceResult } from '../../core/pacing'
import { simulate, type SimulationResult } from '../../core/simulate'
import { MAX_SAVINGS_PCT, type BudgetInput } from '../../core/types'
import { detectIntent, type CategoryRef, type Classifier, type Intent } from './parse'

export type { Intent } from './parse'

export interface AssistantContext {
  input: BudgetInput
  budget: BudgetResult
  pace: PaceResult
  categories: readonly CategoryRef[]
  savedTotalCents: Cents
  classify?: Classifier
  t: (key: string, vars?: Record<string, string | number>) => string
  money: (cents: Cents) => string
}

export interface AssistantReply {
  intent: Intent['type']
  text: string
  numbers: string[]
}

type Vars = Record<string, string | number>

const HELP_EXAMPLES = 6

export function answer(question: string, ctx: AssistantContext): AssistantReply {
  const intent = detectIntent(question, ctx.categories, ctx.classify)
  const numbers: string[] = []
  const parts: string[] = []
  const money = (cents: Cents) => track(ctx.money(cents))
  const pct = (value: number) => track(ctx.t('assistant:format.pct', { value }))
  const say = (key: string, vars?: Vars) => parts.push(ctx.t(`assistant:${key}`, vars))
  function track(s: string): string {
    if (!numbers.includes(s)) numbers.push(s)
    return s
  }
  const categoryName = (id: string) => ctx.categories.find((c) => c.id === id)?.name ?? id

  const spendingIntent = ['afford', 'category_left', 'today', 'week', 'total_left'].includes(intent.type)
  if (spendingIntent && ctx.budget.status === 'deficit') {
    say('deficit', { shortfall: money(ctx.budget.shortfallCents) })
    return { intent: intent.type, text: parts.join(' '), numbers }
  }

  switch (intent.type) {
    case 'afford': {
      const { amountCents, categoryId } = intent
      const result = canAfford(ctx.pace, amountCents, categoryId)
      const cat = categoryId ? ctx.pace.categories.find((c) => c.categoryId === categoryId) : undefined
      if (result.verdict === 'no') {
        if (cat && result.remainingAfterCents < 0) {
          say('afford.noCategory', {
            amount: money(amountCents),
            category: categoryName(cat.categoryId),
            available: money(cat.remainingCents),
          })
        } else {
          say('afford.no', { amount: money(amountCents), available: money(ctx.pace.totalRemainingCents) })
        }
        break
      }
      if (cat) {
        const scoped = canAfford(
          { ...ctx.pace, totalRemainingCents: cat.remainingCents, dailyCents: cat.dailyCents, categories: [cat] },
          amountCents,
          cat.categoryId,
        )
        const fits = result.verdict === 'yes' && scoped.verdict === 'yes'
        say(fits ? 'afford.yesCategory' : 'afford.tightCategory', {
          amount: money(amountCents),
          category: categoryName(cat.categoryId),
          left: money(result.remainingAfterCents),
          daily: money(scoped.dailyAfterCents),
        })
      } else {
        say(result.verdict === 'yes' ? 'afford.yes' : 'afford.tight', {
          amount: money(amountCents),
          left: money(result.remainingAfterCents),
          daily: money(result.dailyAfterCents),
        })
      }
      break
    }
    case 'category_left': {
      const cat = ctx.pace.categories.find((c) => c.categoryId === intent.categoryId)
      if (!cat) {
        say('help.intro')
        break
      }
      say('category.left', {
        category: categoryName(cat.categoryId),
        left: money(cat.remainingCents),
        daily: money(cat.dailyCents),
      })
      if (cat.alert === 'exceeded') say('category.exceeded')
      else if (cat.alert === 'exhausted') say('category.exhausted')
      else if (cat.alert === 'warning') say('category.warning', { used: pct(cat.usedPct) })
      break
    }
    case 'today':
      say('today', { daily: money(ctx.pace.dailyCents), days: ctx.pace.daysLeft })
      break
    case 'week':
      say('week', { weekly: money(ctx.pace.weeklyCents) })
      break
    case 'total_left':
      say('totalLeft', {
        left: money(ctx.pace.totalRemainingCents),
        spent: money(ctx.pace.totalSpentCents),
        limit: money(ctx.pace.totalLimitCents),
      })
      break
    case 'whatif_savings': {
      const sim = simulate(ctx.input, { savingsPct: intent.pct })
      const s = sim.scenario
      if (intent.pct > MAX_SAVINGS_PCT) say('whatif.savings.capped', { max: pct(MAX_SAVINGS_PCT) })
      if (s.status === 'deficit' || s.status === 'below_minimums') {
        say(`whatif.savings.${s.status === 'deficit' ? 'deficit' : 'belowMinimums'}`, { max: pct(s.maxSavingsPct) })
        break
      }
      say(s.status === 'reduced_savings' ? 'whatif.savings.reduced' : 'whatif.savings.ok', {
        pct: pct(s.requestedSavingsPct),
        max: pct(s.maxSavingsPct),
        savings: money(s.savingsCents),
        spendable: money(s.spendableCents),
      })
      sayDiff(sim)
      break
    }
    case 'whatif_income': {
      const delta = intent.deltaCents ?? (intent.incomeCents ?? ctx.budget.incomeCents) - ctx.budget.incomeCents
      const sim = simulate(ctx.input, { incomeDeltaCents: delta })
      const s = sim.scenario
      const income = money(s.incomeCents)
      if (s.status === 'deficit' || s.status === 'below_minimums') {
        say(`whatif.income.${s.status === 'deficit' ? 'deficit' : 'belowMinimums'}`, {
          income,
          shortfall: money(s.shortfallCents),
        })
        break
      }
      say(s.status === 'reduced_savings' ? 'whatif.income.reduced' : 'whatif.income.ok', {
        income,
        requested: pct(s.requestedSavingsPct),
        max: pct(s.maxSavingsPct),
        pct: pct(s.savingsPct),
        savings: money(s.savingsCents),
        spendable: money(s.spendableCents),
      })
      sayDiff(sim)
      break
    }
    case 'savings_status': {
      const b = ctx.budget
      if (b.savingsCents > 0) say('savings.planned', { savings: money(b.savingsCents), pct: pct(b.savingsPct) })
      else say('savings.none')
      if (b.savingsPct < b.requestedSavingsPct) {
        say('savings.reduced', { requested: pct(b.requestedSavingsPct), pct: pct(b.savingsPct) })
      }
      say('savings.total', { saved: money(ctx.savedTotalCents) })
      break
    }
    case 'help':
      say('help.intro')
      for (let i = 1; i <= HELP_EXAMPLES; i++) parts.push(`– ${ctx.t(`assistant:help.example${i}`)}`)
      return { intent: intent.type, text: parts.join('\n'), numbers }
  }

  function sayDiff(sim: SimulationResult) {
    const diff = sim.spendableDiffCents
    if (diff === 0) say('whatif.diff.same')
    else say(diff > 0 ? 'whatif.diff.more' : 'whatif.diff.less', { diff: money(Math.abs(diff)) })
  }

  return { intent: intent.type, text: parts.join(' '), numbers }
}
