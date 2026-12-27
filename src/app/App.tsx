import { lazy, Suspense, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router'
import { useData } from '../data/store'
import { ExpenseDialogProvider } from '../features/expenses/expenseDialogContext'
import { ErrorState, LoadingState } from '../ui/primitives'
import { AppShell } from './AppShell'
import { StartPage } from './StartPage'

const DashboardPage = lazy(() => import('../features/dashboard/DashboardPage'))
const OnboardingPage = lazy(() => import('../features/onboarding/OnboardingPage'))
const ExpensesPage = lazy(() => import('../features/expenses/ExpensesPage'))
const RecurringPage = lazy(() => import('../features/expenses/RecurringPage'))
const ImportPage = lazy(() => import('../features/import/ImportPage'))
const AssistantPage = lazy(() => import('../features/assistant/AssistantPage'))
const SettingsPage = lazy(() => import('../features/settings/SettingsPage'))
const BudgetSettingsPage = lazy(() => import('../features/settings/BudgetSettingsPage'))
const PrivacyPage = lazy(() => import('../features/settings/PrivacyPage'))

function Gate({ children, onboarding = false }: { children: ReactNode; onboarding?: boolean }) {
  const { space, status, data, reload } = useData()
  if (!space) return <Navigate to="/start" replace />
  if (status === 'loading') return <LoadingState />
  if (status === 'error') return <ErrorState onRetry={() => void reload()} />
  const done = data.profile?.onboardingDone ?? false
  if (!done && !onboarding) return <Navigate to="/onboarding" replace />
  if (done && onboarding) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

export function App() {
  const { space } = useData()
  return (
    <HashRouter>
      <ExpenseDialogProvider>
        <Suspense fallback={<LoadingState />}>
          <Routes>
            <Route path="/start" element={space ? <Navigate to="/dashboard" replace /> : <StartPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route
              path="/onboarding"
              element={
                <Gate onboarding>
                  <OnboardingPage />
                </Gate>
              }
            />
            <Route
              element={
                <Gate>
                  <AppShell />
                </Gate>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/expenses" element={<ExpensesPage />} />
              <Route path="/expenses/recurring" element={<RecurringPage />} />
              <Route path="/expenses/import" element={<ImportPage />} />
              <Route path="/assistant" element={<AssistantPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/settings/budget" element={<BudgetSettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to={space ? '/dashboard' : '/start'} replace />} />
          </Routes>
        </Suspense>
      </ExpenseDialogProvider>
    </HashRouter>
  )
}
