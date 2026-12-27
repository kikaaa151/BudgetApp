import { accountBalance, balanceEffectFor, type BalanceEntry } from '../core/cash'
import type { IsoDate } from '../core/period'
import type { AccountRow, AppData } from './types'

export function isSpendable(account: Pick<AccountRow, 'kind'>): boolean {
  return account.kind !== 'savings'
}

export function spendableAccounts(accounts: readonly AccountRow[]): AccountRow[] {
  return accounts.filter(isSpendable)
}

export function defaultAccount(accounts: readonly AccountRow[]): AccountRow | undefined {
  return accounts.find((a) => a.kind === 'bank') ?? accounts.find((a) => a.kind === 'cash')
}

export function accountFor(accounts: readonly AccountRow[], accountId: string | null | undefined): AccountRow | undefined {
  return accounts.find((a) => a.id === accountId) ?? defaultAccount(accounts)
}

export type BalanceMode = 'manual' | 'statement'

export function balanceLink(
  accounts: readonly AccountRow[],
  date: IsoDate,
  now: string,
  { accountId, mode = 'manual', alreadyInBalance = false }: { accountId?: string | null; mode?: BalanceMode; alreadyInBalance?: boolean } = {},
): { accountId: string | null; balanceAt: string | null } {
  const account = accountFor(accounts, accountId)
  if (!account) return { accountId: null, balanceAt: null }
  if (alreadyInBalance) return { accountId: account.id, balanceAt: null }
  if (mode === 'statement') return { accountId: account.id, balanceAt: balanceEffectFor(date, account, now) }
  return { accountId: account.id, balanceAt: date >= account.asOf.slice(0, 10) && now > account.asOf ? now : null }
}

export function balanceEntries(data: Pick<AppData, 'expenses' | 'fixed_payments' | 'income_receipts'>): BalanceEntry[] {
  return [
    ...data.expenses.map((e) => ({ accountId: e.accountId, amountCents: -e.amountCents, balanceAt: e.balanceAt })),
    ...data.fixed_payments.map((p) => ({ accountId: p.accountId, amountCents: -p.amountCents, balanceAt: p.balanceAt })),
    ...data.income_receipts.map((r) => ({ accountId: r.accountId, amountCents: r.amountCents, balanceAt: r.balanceAt })),
  ]
}

export function balances(data: Pick<AppData, 'accounts' | 'expenses' | 'fixed_payments' | 'income_receipts'>): Map<string, number> {
  const entries = balanceEntries(data)
  return new Map(data.accounts.map((a) => [a.id, accountBalance(a, entries)]))
}
