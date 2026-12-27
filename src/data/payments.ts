import { paymentId, type DueItem } from '../core/cash'
import type { IsoDate } from '../core/period'
import { balanceLink, type BalanceMode } from './accounts'
import type { AccountRow, FixedPaymentRow } from './types'

export function fixedPaymentRow(
  item: Pick<DueItem, 'fixedId' | 'dueDate' | 'amountCents'>,
  accounts: readonly AccountRow[],
  paidOn: IsoDate,
  now: string,
  options: { accountId?: string | null; mode?: BalanceMode; alreadyInBalance?: boolean } = {},
): FixedPaymentRow {
  return {
    id: paymentId(item.fixedId, item.dueDate),
    updatedAt: now,
    fixedId: item.fixedId,
    dueDate: item.dueDate,
    amountCents: item.amountCents,
    paidOn,
    ...balanceLink(accounts, paidOn, now, options),
  }
}

export const paidKey = (i: Pick<DueItem, 'fixedId' | 'dueDate'>) => i.dueDate + i.fixedId

/** Items due before today are most likely paid already, so they start checked. */
export function initialPaid(items: readonly DueItem[], today: IsoDate): Set<string> {
  return new Set(items.filter((i) => i.dueDate < today).map(paidKey))
}

/** Rows for payments the user says are already reflected in the balance they just entered. */
export function alreadyPaidRows(
  items: readonly DueItem[],
  checked: ReadonlySet<string>,
  accounts: readonly AccountRow[],
  today: IsoDate,
  now: string,
): FixedPaymentRow[] {
  return items
    .filter((i) => checked.has(paidKey(i)))
    .map((i) => fixedPaymentRow(i, accounts, i.dueDate < today ? i.dueDate : today, now, { alreadyInBalance: true }))
}
