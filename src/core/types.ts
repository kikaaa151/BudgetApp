import type { Cents } from './money'

export type Frequency = 'monthly' | 'yearly'
export type Priority = 'low' | 'medium' | 'high'

export interface IncomeSource {
  id: string
  name: string
  amountCents: Cents
  frequency: Frequency
  kind: 'regular' | 'irregular'
}

export interface FixedExpense {
  id: string
  name: string
  amountCents: Cents
  frequency: Frequency
}

export interface CategoryConfig {
  id: string
  key?: DefaultCategoryKey
  name: string
  priority: Priority
  minCents: Cents
  baseShare: number
}

export interface BudgetInput {
  incomes: readonly IncomeSource[]
  fixed: readonly FixedExpense[]
  savingsPct: number
  categories: readonly CategoryConfig[]
}

export const DEFAULT_CATEGORY_KEYS = [
  'food',
  'transport',
  'housing_other',
  'health',
  'entertainment',
  'clothing',
  'other',
] as const

export type DefaultCategoryKey = (typeof DEFAULT_CATEGORY_KEYS)[number]

export const DEFAULT_CATEGORY_SETUP: Record<DefaultCategoryKey, { priority: Priority; baseShare: number }> = {
  food: { priority: 'high', baseShare: 30 },
  transport: { priority: 'medium', baseShare: 15 },
  housing_other: { priority: 'medium', baseShare: 10 },
  health: { priority: 'high', baseShare: 10 },
  entertainment: { priority: 'low', baseShare: 15 },
  clothing: { priority: 'low', baseShare: 10 },
  other: { priority: 'low', baseShare: 10 },
}

export const PRIORITY_FACTOR: Record<Priority, number> = { low: 1, medium: 2, high: 3 }

export const MIN_SAVINGS_PCT = 0
export const MAX_SAVINGS_PCT = 80
