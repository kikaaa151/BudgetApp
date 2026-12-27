import { createContext, lazy, Suspense, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../ui/Button'
import type { ExpenseRow } from '../../data/types'

const ExpenseDialog = lazy(() => import('./ExpenseDialog'))

interface ExpenseDialogApi {
  openNew: () => void
  openEdit: (expense: ExpenseRow) => void
}

const Ctx = createContext<ExpenseDialogApi | null>(null)

export function ExpenseDialogProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; expense: ExpenseRow | null }>({ open: false, expense: null })
  const openNew = useCallback(() => setState({ open: true, expense: null }), [])
  const openEdit = useCallback((expense: ExpenseRow) => setState({ open: true, expense }), [])
  const api = useMemo(() => ({ openNew, openEdit }), [openNew, openEdit])
  return (
    <Ctx.Provider value={api}>
      {children}
      {state.open ? (
        <Suspense fallback={null}>
          <ExpenseDialog expense={state.expense} onClose={() => setState({ open: false, expense: null })} />
        </Suspense>
      ) : null}
    </Ctx.Provider>
  )
}

export function useExpenseDialog(): ExpenseDialogApi {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useExpenseDialog must be used inside ExpenseDialogProvider')
  return ctx
}

export function AddExpenseButton({ className = '', block }: { className?: string; block?: boolean }) {
  const { t } = useTranslation()
  const { openNew } = useExpenseDialog()
  return (
    <Button variant="primary" icon={Plus} block={block} className={className} onClick={openNew}>
      {t('actions.addExpense')}
    </Button>
  )
}
