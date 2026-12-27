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
