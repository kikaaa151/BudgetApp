import type { ExpenseRow } from '../../data/types'

export interface ExpenseDialogProps {
  expense: ExpenseRow | null
  onClose: () => void
}

export default function ExpenseDialog({ onClose }: ExpenseDialogProps) {
  onClose()
  return null
}
