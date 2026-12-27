import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { useData } from '../data/store'
import { ExpenseDialogProvider } from '../features/expenses/expenseDialogContext'
import { useAuth } from '../lib/auth'
import { cleanAuthUrl, initialRedirect, isCloudConfigured } from '../lib/supabase'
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
const budgetPage = <K extends keyof typeof import('../features/settings/BudgetPages')>(name: K) =>
  lazy(() => import('../features/settings/BudgetPages').then((m) => ({ default: m[name] })))
const AccountsSettingsPage = budgetPage('AccountsSettingsPage')
const IncomeSettingsPage = budgetPage('IncomeSettingsPage')
const FixedSettingsPage = budgetPage('FixedSettingsPage')
const SavingsSettingsPage = budgetPage('SavingsSettingsPage')
const GoalsSettingsPage = budgetPage('GoalsSettingsPage')
const CategoriesSettingsPage = budgetPage('CategoriesSettingsPage')
const AppearanceSettingsPage = budgetPage('AppearanceSettingsPage')
const AccountSettingsPage = lazy(() => import('../features/settings/AccountSettingsPage'))
const DataSettingsPage = lazy(() => import('../features/settings/DataSettingsPage'))
const PrivacyPage = lazy(() => import('../features/settings/PrivacyPage'))
const LoginPage = lazy(() => import('../features/auth/LoginPage'))
const RegisterPage = lazy(() => import('../features/auth/RegisterPage'))
const ForgotPage = lazy(() => import('../features/auth/ForgotPage'))
const ResetPasswordPage = lazy(() => import('../features/auth/ResetPasswordPage'))
const MoveLocalDataPage = lazy(() => import('../features/auth/MoveLocalDataPage'))

function Gate({ children, onboarding = false }: { children: ReactNode; onboarding?: boolean }) {
  const { space, status, data, reload, migration } = useData()
  if (!space) return <Navigate to="/start" replace />
  if (status === 'loading') return <LoadingState />
  if (status === 'error') return <ErrorState onRetry={() => void reload()} />
  if (migration) return <MoveLocalDataPage />
  const done = data.profile?.onboardingDone ?? false
  if (!done && !onboarding) return <Navigate to="/onboarding" replace />
  if (done && onboarding) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

/** Login screens are only for signed-out users of a configured project. */
function SignedOutOnly({ children }: { children: ReactNode }) {
  const { space } = useData()
  if (!isCloudConfigured) return <Navigate to="/start" replace />
  if (space === 'cloud') return <Navigate to="/dashboard" replace />
  return <>{children}</>
}

/** After an OAuth / e-mail link (`?code=` is exchanged by supabase-js), clean the URL and open the right screen. */
function AuthRedirect() {
  const { ready, user, recovery } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const pending = useRef(initialRedirect.callback || initialRedirect.recovery)

  useEffect(() => {
    if (!ready) return
    let route: string | null = null
    if (recovery && user) route = pathname === '/reset-password' ? null : '/reset-password'
    else if (pending.current) route = user ? '/dashboard' : '/login'
    pending.current = false
    if (!route) return
    cleanAuthUrl(route)
    navigate(route, { replace: true })
  }, [ready, user, recovery, pathname, navigate])

  return null
}

export function App() {
  const { ready } = useAuth()
  const { space } = useData()
  if (!ready) return <LoadingState />
  return (
    <HashRouter>
      <AuthRedirect />
      <ExpenseDialogProvider>
        <Suspense fallback={<LoadingState />}>
          <Routes>
            <Route path="/start" element={space ? <Navigate to="/dashboard" replace /> : <StartPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route
              path="/login"
              element={
                <SignedOutOnly>
                  <LoginPage />
                </SignedOutOnly>
              }
            />
            <Route
              path="/register"
              element={
                <SignedOutOnly>
                  <RegisterPage />
                </SignedOutOnly>
              }
            />
            <Route
              path="/forgot"
              element={
                <SignedOutOnly>
                  <ForgotPage />
                </SignedOutOnly>
              }
            />
            <Route path="/reset-password" element={isCloudConfigured ? <ResetPasswordPage /> : <Navigate to="/start" replace />} />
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
              <Route path="/settings/budget" element={<Navigate to="/settings" replace />} />
              <Route path="/settings/accounts" element={<AccountsSettingsPage />} />
              <Route path="/settings/income" element={<IncomeSettingsPage />} />
              <Route path="/settings/fixed" element={<FixedSettingsPage />} />
              <Route path="/settings/savings" element={<SavingsSettingsPage />} />
              <Route path="/settings/goals" element={<GoalsSettingsPage />} />
              <Route path="/settings/categories" element={<CategoriesSettingsPage />} />
              <Route path="/settings/appearance" element={<AppearanceSettingsPage />} />
              <Route path="/settings/account" element={<AccountSettingsPage />} />
              <Route path="/settings/data" element={<DataSettingsPage />} />
            </Route>
            <Route path="*" element={<Navigate to={space ? '/dashboard' : '/start'} replace />} />
          </Routes>
        </Suspense>
      </ExpenseDialogProvider>
    </HashRouter>
  )
}
