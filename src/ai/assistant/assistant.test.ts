import { describe, expect, it } from 'vitest'
import { computeBudget } from '../../core/budget'
import { canAfford, computePace, type Expense } from '../../core/pacing'
import { periodFor } from '../../core/period'
import { simulate } from '../../core/simulate'
import {
  DEFAULT_CATEGORY_KEYS,
  DEFAULT_CATEGORY_SETUP,
  type BudgetInput,
  type CategoryConfig,
  type DefaultCategoryKey,
} from '../../core/types'
import de from '../../i18n/locales/de/assistant.json'
import en from '../../i18n/locales/en/assistant.json'
import sk from '../../i18n/locales/sk/assistant.json'
import { answer, type AssistantContext } from './assistant'
import { detectIntent, extractAmount, extractPercent } from './parse'

type Tree = { [key: string]: string | Tree }

function makeT(dict: Tree) {
  return (key: string, vars: Record<string, string | number> = {}) => {
    let node: string | Tree | undefined = dict
    for (const part of key.replace(/^assistant:/, '').split('.')) {
      node = typeof node === 'object' ? node[part] : undefined
    }
    if (typeof node !== 'string') throw new Error(`Missing key ${key}`)
    return node.replace(/\{\{(\w+)\}\}/g, (_, v: string) => String(vars[v]))
  }
}

const money = (cents: number) => new Intl.NumberFormat('sk-SK', { style: 'currency', currency: 'EUR' }).format(cents / 100)

const NAMES: Record<DefaultCategoryKey, string> = {
  food: 'Jedlo',
  transport: 'Doprava',
  housing_other: 'Domácnosť',
  health: 'Zdravie',
  entertainment: 'Zábava',
  clothing: 'Oblečenie',
  other: 'Iné',
}
const MINIMUMS: Partial<Record<DefaultCategoryKey, number>> = { food: 30_000, transport: 10_000 }

const categories: CategoryConfig[] = DEFAULT_CATEGORY_KEYS.map((key) => ({
  id: key,
  key,
  name: NAMES[key],
  minCents: MINIMUMS[key] ?? 0,
  ...DEFAULT_CATEGORY_SETUP[key],
}))

const input: BudgetInput = {
  incomes: [{ id: 'salary', name: 'Mzda', amountCents: 215_000, frequency: 'monthly', kind: 'regular' }],
  fixed: [{ id: 'rent', name: 'Nájom', amountCents: 65_000, frequency: 'monthly' }],
  savingsPct: 20,
  categories,
}

const period = periodFor('2027-01-10', 1)
const today = '2027-01-10'

function makeCtx(expenses: Expense[] = [], dict: Tree = sk, override: Partial<AssistantContext> = {}): AssistantContext {
  const budgetInput = override.input ?? input
  const budget = computeBudget(budgetInput)
  const priorities = new Map(budgetInput.categories.map((c) => [c.id, c.priority]))
  const pace = computePace(budget.allocations, priorities, expenses, period, today)
  return {
    input: budgetInput,
    budget,
    pace,
    categories: budgetInput.categories,
    savedTotalCents: 123_450,
    t: makeT(dict),
    money,
    ...override,
  }
}

const ctx = makeCtx([
  { categoryId: 'food', amountCents: 12_000, date: '2027-01-05' },
  { categoryId: 'entertainment', amountCents: 3_000, date: '2027-01-06' },
])
const cat = (id: string) => ctx.pace.categories.find((c) => c.categoryId === id)!

describe('parse', () => {
  it('extracts amounts in various formats', () => {
    expect(extractAmount('za 60 €')).toBe(6000)
    expect(extractAmount('60€')).toBe(6000)
    expect(extractAmount('60 eur')).toBe(6000)
    expect(extractAmount('niečo za 60,50')).toBe(6050)
    expect(extractAmount('1 200 €')).toBe(120_000)
    expect(extractAmount('za 60')).toBe(6000)
    expect(extractAmount('for €60')).toBe(6000)
    expect(extractAmount('bez čísla')).toBeNull()
  })

  it('does not mistake a percentage for money', () => {
    expect(extractAmount('šetriť 30 %')).toBeNull()
    expect(extractAmount('30% a potom za 60 €')).toBe(6000)
    expect(extractPercent('30 %')).toBe(30)
    expect(extractPercent('30%')).toBe(30)
    expect(extractPercent('30 percent')).toBe(30)
    expect(extractPercent('60 €')).toBeNull()
  })

  it.each([
    ['Môžem si kúpiť niečo za 60 €?', { type: 'afford', amountCents: 6000 }],
    ['mozem si kupit nieco za 60 eur', { type: 'afford', amountCents: 6000 }],
    ['mozem minut 60 na obed', { type: 'afford', amountCents: 6000, categoryId: 'food' }],
    ['Môžem dať 40 € za benzín?', { type: 'afford', amountCents: 4000, categoryId: 'transport' }],
    ['Can I buy shoes for 60?', { type: 'afford', amountCents: 6000 }],
    ['Kann ich mir Kleidung für 60 € kaufen?', { type: 'afford', amountCents: 6000, categoryId: 'clothing' }],
    ['Koľko mi ostalo na jedlo?', { type: 'category_left', categoryId: 'food' }],
    ['kolko mi ostalo na potraviny', { type: 'category_left', categoryId: 'food' }],
    ['Koľko mám ešte na zábavu?', { type: 'category_left', categoryId: 'entertainment' }],
    ['How much is left for food?', { type: 'category_left', categoryId: 'food' }],
    ['Wie viel bleibt für Essen?', { type: 'category_left', categoryId: 'food' }],
    ['Koľko môžem dnes minúť?', { type: 'today' }],
    ['kolko mozem dnes minut', { type: 'today' }],
    ['How much can I spend today?', { type: 'today' }],
    ['Koľko môžem minúť tento týždeň?', { type: 'week' }],
    ['Koľko mi ostalo tento mesiac?', { type: 'total_left' }],
    ['kolko mi zostava', { type: 'total_left' }],
    ['Čo ak chcem šetriť 30 %?', { type: 'whatif_savings', pct: 30 }],
    ['co ak chcem setrit 30%', { type: 'whatif_savings', pct: 30 }],
    ['What if I save 30%?', { type: 'whatif_savings', pct: 30 }],
    ['Was wäre, wenn ich 25 Prozent spare?', { type: 'whatif_savings', pct: 25 }],
    ['Čo ak budem zarábať o 200 € viac?', { type: 'whatif_income', deltaCents: 20_000 }],
    ['co ak budem zarabat o 100 eur menej', { type: 'whatif_income', deltaCents: -10_000 }],
    ['Čo ak bude príjem 2000 €?', { type: 'whatif_income', incomeCents: 200_000 }],
    ['What if I earn €200 more?', { type: 'whatif_income', deltaCents: 20_000 }],
    ['Koľko som ušetril?', { type: 'savings_status' }],
    ['ako mi ide sporenie', { type: 'savings_status' }],
    ['How much have I saved?', { type: 'savings_status' }],
    ['Ahoj', { type: 'help' }],
  ])('%s', (question, expected) => {
    expect(detectIntent(question, categories)).toEqual(expected)
  })

  it('uses the classifier only with enough confidence', () => {
    const q = 'Môžem si kúpiť niečo za 60 €?'
    expect(detectIntent(q, categories, () => ({ categoryId: 'health', confidence: 0.8 }))).toEqual({
      type: 'afford',
      amountCents: 6000,
      categoryId: 'health',
    })
    expect(detectIntent(q, categories, () => ({ categoryId: 'health', confidence: 0.5 }))).toEqual({
      type: 'afford',
      amountCents: 6000,
    })
  })

  it('matches custom category names by stem', () => {
    const custom = [{ id: 'pets', name: 'Zvieratá' }]
    expect(detectIntent('Koľko mi ostalo na zvieratko?', custom)).toEqual({ type: 'category_left', categoryId: 'pets' })
  })
})

describe('answer', () => {
  it('afford: yes', () => {
    const r = canAfford(ctx.pace, 1000)
    expect(r.verdict).toBe('yes')
    const reply = answer('Môžem si kúpiť niečo za 10 €?', ctx)
    expect(reply.intent).toBe('afford')
    expect(reply.text).toContain('Áno')
    expect(reply.text).toContain(money(r.remainingAfterCents))
    expect(reply.text).toContain(money(r.dailyAfterCents))
    expect(reply.numbers).toContain(money(1000))
  })

  it('afford: tight', () => {
    const amount = ctx.pace.dailyCents * 7 + 100
    expect(canAfford(ctx.pace, amount).verdict).toBe('tight')
    const reply = answer(`Môžem si kúpiť niečo za ${amount / 100} €?`, ctx)
    expect(reply.text).toContain('tesné')
    expect(reply.text).toContain(money(canAfford(ctx.pace, amount).remainingAfterCents))
  })

  it('afford: no', () => {
    const amount = ctx.pace.totalRemainingCents + 100
    const reply = answer(`mozem si kupit nieco za ${amount / 100} eur`, ctx)
    expect(reply.text).toContain('radšej nie')
    expect(reply.text).toContain(money(ctx.pace.totalRemainingCents))
  })

  it('afford in a category reports the category pool', () => {
    const food = cat('food')
    const yes = answer('Môžem minúť 20 € na obed?', ctx)
    expect(yes.text).toContain('V kategórii Jedlo')
    expect(yes.text).toContain(money(canAfford(ctx.pace, 2000, 'food').remainingAfterCents))
    expect(yes.text).toContain(money(Math.floor((food.remainingCents - 2000) / ctx.pace.daysLeft)))

    const tooMuch = food.remainingCents + 100
    const no = answer(`Môžem minúť ${tooMuch / 100} € na jedlo?`, ctx)
    expect(no.text).toContain('V kategórii Jedlo ti zostáva')
    expect(no.text).toContain(money(food.remainingCents))
  })

  it('category_left with alert', () => {
    const fun = cat('entertainment')
    const reply = answer('Koľko mi ostalo na zábavu?', ctx)
    expect(reply.intent).toBe('category_left')
    expect(reply.text).toContain(money(fun.remainingCents))
    expect(reply.text).toContain(money(fun.dailyCents))

    const heavy = makeCtx([{ categoryId: 'food', amountCents: Math.ceil(cat('food').limitCents * 0.9), date: today }])
    const warn = answer('kolko mi ostalo na jedlo', heavy)
    expect(warn.text).toContain('Z limitu máš minuté už')
    expect(warn.numbers).toContain(`${heavy.pace.categories.find((c) => c.categoryId === 'food')!.usedPct} %`)
  })

  it('today, week, total_left', () => {
    const t = answer('Koľko môžem dnes minúť?', ctx)
    expect(t.text).toContain(money(ctx.pace.dailyCents))
    expect(t.text).toContain(String(ctx.pace.daysLeft))
    expect(answer('kolko mam na tento tyzden', ctx).text).toContain(money(ctx.pace.weeklyCents))
    const total = answer('Koľko mi ostalo tento mesiac?', ctx)
    expect(total.text).toContain(money(ctx.pace.totalRemainingCents))
    expect(total.text).toContain(money(ctx.pace.totalSpentCents))
  })

  it('whatif_savings feasible', () => {
    const sim = simulate(input, { savingsPct: 30 })
    const reply = answer('Čo ak chcem šetriť 30 %?', ctx)
    expect(sim.scenario.savingsCents).toBe(64_500)
    expect(reply.text).toContain('30 % z príjmu')
    expect(reply.text).toContain(money(64_500))
    expect(reply.text).toContain(money(sim.scenario.spendableCents))
    expect(reply.text).toContain(money(Math.abs(sim.spendableDiffCents)))
    expect(reply.text).toContain('menej')
  })

  it('category_left says a drained donor is used up', () => {
    const drained = makeCtx([{ categoryId: 'food', amountCents: cat('food').limitCents + 200_000, date: today }])
    const fun = drained.pace.categories.find((c) => c.categoryId === 'entertainment')!
    expect(fun.alert).toBe('exhausted')
    expect(answer('Koľko mi ostalo na zábavu?', drained).text).toContain('Limit v tejto kategórii je vyčerpaný')
  })

  it('whatif_savings infeasible states the real maximum', () => {
    const sim = simulate(input, { savingsPct: 78 })
    expect(sim.scenario.status).toBe('reduced_savings')
    const reply = answer('co ak chcem setrit 78 %', ctx)
    expect(reply.text).toContain('Reálne maximum je')
    expect(reply.text).toContain(`${sim.scenario.maxSavingsPct} %`)
    expect(reply.text).toContain(money(sim.scenario.savingsCents))
    expect(answer('Čo ak chcem šetriť 95 %?', ctx).text).toContain('80 %')
  })

  it('whatif_income with delta and absolute income', () => {
    const delta = simulate(input, { incomeDeltaCents: 20_000 })
    const r1 = answer('Čo ak budem zarábať o 200 € viac?', ctx)
    expect(r1.text).toContain(money(delta.scenario.incomeCents))
    expect(r1.text).toContain(money(delta.scenario.spendableCents))
    expect(r1.text).toContain('viac')

    const abs = simulate(input, { incomeDeltaCents: 200_000 - 215_000 })
    const r2 = answer('Čo ak bude príjem 2000 €?', ctx)
    expect(r2.text).toContain(money(200_000))
    expect(r2.text).toContain(money(abs.scenario.savingsCents))

    expect(answer('co ak bude prijem 600 eur', ctx).text).toContain('nepokryl')
  })

  it('savings_status', () => {
    const reply = answer('Koľko som ušetril?', ctx)
    expect(reply.text).toContain(money(ctx.budget.savingsCents))
    expect(reply.text).toContain('20 %')
    expect(reply.text).toContain(money(123_450))
  })

  it('help lists examples', () => {
    const reply = answer('neviem', ctx)
    expect(reply.intent).toBe('help')
    expect(reply.text).toContain('Koľko môžem dnes minúť?')
  })

  it('handles a deficit budget calmly', () => {
    const deficit = makeCtx([], sk, {
      input: { ...input, fixed: [{ id: 'rent', name: 'Nájom', amountCents: 250_000, frequency: 'monthly' }] },
    })
    expect(deficit.budget.status).toBe('deficit')
    const reply = answer('Môžem si kúpiť niečo za 60 €?', deficit)
    expect(reply.text).toContain(money(deficit.budget.shortfallCents))
    expect(answer('Koľko môžem dnes minúť?', deficit).text).toContain('nič nezostáva')
    expect(answer('Čo ak chcem šetriť 10 %?', deficit).text).toContain('Sporiť sa teraz nedá')
  })

  it('answers in English and German', () => {
    const enCtx = makeCtx([], en)
    expect(answer('How much can I spend today?', enCtx).text).toContain(money(enCtx.pace.dailyCents))
    expect(answer('What if I save 30%?', enCtx).text).toContain('30%')
    const deCtx = makeCtx([], de)
    expect(answer('Wie viel bleibt für Essen?', deCtx).text).toContain('In Jedlo bleiben dir')
  })
})

describe('translations', () => {
  const keys = (tree: Tree, prefix = ''): string[] =>
    Object.entries(tree)
      .flatMap(([k, v]) => (typeof v === 'string' ? [prefix + k] : keys(v, `${prefix}${k}.`)))
      .sort()

  it('sk, en and de have identical keys', () => {
    expect(keys(en)).toEqual(keys(sk))
    expect(keys(de)).toEqual(keys(sk))
  })
})
