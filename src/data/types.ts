import type { Cents } from '../core/money'
import type { IsoDate } from '../core/period'
import type { RecurringFrequency } from '../core/recurring'
import type { CategoryConfig, FixedExpense, IncomeSource } from '../core/types'

export type Language = 'sk' | 'en' | 'de'

interface Row {
  id: string
  updatedAt: string
}

export interface Profile {
  payday: number
  savingsPct: number
  windfallSavingsPct: number
  onboardingDone: boolean
  language: Language
  createdAt: string
  updatedAt: string
}

export type IncomeRow = IncomeSource & Row
export type FixedRow = FixedExpense & Row & { dueDay: number; dueMonth: number | null }
export type CategoryRow = CategoryConfig & Row

interface BalanceLink {
  accountId: string | null
  balanceAt: string | null
}

export interface AccountRow extends Row {
  name: string
  kind: 'bank' | 'cash' | 'savings'
  balanceCents: Cents
  asOf: string
  createdAt?: string
}

export interface FixedPaymentRow extends Row, BalanceLink {
  fixedId: string
  dueDate: IsoDate
  amountCents: Cents
  paidOn: IsoDate
}

export interface IncomeReceiptRow extends Row, BalanceLink {
  sourceId: string
  amountCents: Cents
  receivedOn: IsoDate
  note: string
}

export interface GoalRow extends Row {
  kind: 'goal' | 'reserve'
  name: string
  targetCents: Cents
  savedCents: Cents
  targetDate: IsoDate | null
  reserveMonths: 1 | 3 | 6 | null
}

export interface ExpenseRow extends Row, BalanceLink {
  amountCents: Cents
  description: string
  categoryId: string
  spentOn: IsoDate
  source: 'manual' | 'import' | 'recurring'
  recurringId: string | null
  importHash: string | null
}

export interface RecurringRow extends Row {
  amountCents: Cents
  description: string
  categoryId: string
  frequency: RecurringFrequency
  startDate: IsoDate
  endDate: IsoDate | null
  occurrences: number
  active: boolean
}

export interface CorrectionRow extends Row {
  description: string
  categoryId: string
}

export interface ClosureRow extends Row {
  periodStart: IsoDate
  periodEnd: IsoDate
  limitCents: Cents
  spentCents: Cents
  savingsCents: Cents
  carryoverCents: Cents
}

export interface Tables {
  accounts: AccountRow
  income_sources: IncomeRow
  income_receipts: IncomeReceiptRow
  fixed_expenses: FixedRow
  fixed_payments: FixedPaymentRow
  categories: CategoryRow
  goals: GoalRow
  expenses: ExpenseRow
  recurring_payments: RecurringRow
  classifier_corrections: CorrectionRow
  period_closures: ClosureRow
}

export type TableName = keyof Tables

export const TABLES: readonly TableName[] = [
  'categories',
  'income_sources',
  'income_receipts',
  'fixed_expenses',
  'goals',
  'recurring_payments',
  'expenses',
  'classifier_corrections',
  'period_closures',
  'accounts',
  'fixed_payments',
]

export type AppData = { profile: Profile | null } & { [K in TableName]: Tables[K][] }

export function emptyData(): AppData {
  return {
    profile: null,
    accounts: [],
    income_sources: [],
    income_receipts: [],
    fixed_expenses: [],
    fixed_payments: [],
    categories: [],
    goals: [],
    expenses: [],
    recurring_payments: [],
    classifier_corrections: [],
    period_closures: [],
  }
}
