import { House, List, MessageCircle, SlidersHorizontal } from 'lucide-react'
import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet, useLocation } from 'react-router'
import { useData } from '../data/store'
import { AddExpenseButton } from '../features/expenses/expenseDialogContext'
import { Button } from '../ui/Button'
import { LoadingState } from '../ui/primitives'
import { ThemeToggle } from '../ui/ThemeToggle'
import { SyncStatusLine } from './SyncStatusLine'

const ITEMS = [
  { to: '/dashboard', icon: House, key: 'nav.dashboard' },
  { to: '/expenses', icon: List, key: 'nav.expenses' },
  { to: '/assistant', icon: MessageCircle, key: 'nav.assistant' },
  { to: '/settings', icon: SlidersHorizontal, key: 'nav.settings' },
] as const

const ADDBAR_ROUTES = ['/dashboard', '/expenses']

export function AppShell() {
  const { t } = useTranslation()
  const { space, leave } = useData()
  const { pathname } = useLocation()
  const withAddBar = ADDBAR_ROUTES.some((r) => pathname === r)

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[232px_1fr]">
      <nav aria-label={t('nav.main')} className="hidden border-r border-line bg-surface px-4 py-6 lg:flex lg:flex-col lg:gap-1">
        <span className="px-3 pb-6 font-semibold">{t('appName')}</span>
        {ITEMS.map(({ to, icon: Icon, key }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex min-h-11 items-center gap-3 rounded-sm px-3 text-sm ${
                isActive ? 'bg-accent-soft font-medium text-accent' : 'text-text hover:bg-accent-soft'
              }`
            }
          >
            <Icon className="size-5" aria-hidden />
            {t(key)}
          </NavLink>
        ))}
        <div className="sticky bottom-6 mt-auto pt-6">
          <ThemeToggle />
        </div>
      </nav>

      <div className="min-w-0">
        <header className="flex h-12 items-center justify-between border-b border-line bg-surface pr-1 pl-4 lg:hidden">
          <span className="font-semibold">{t('appName')}</span>
          <ThemeToggle compact />
        </header>
        {space === 'demo' ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-line bg-surface px-4 text-sm lg:px-12">
            <span className="py-2">{t('demo.banner')}</span>
            <Button variant="link" onClick={() => void leave({ wipe: true })}>
              {t('demo.leave')}
            </Button>
          </div>
        ) : null}
        <main
          className={`mx-auto w-full max-w-[1120px] px-4 pt-4 lg:px-12 lg:pt-8 lg:pb-12 ${
            withAddBar
              ? 'pb-[calc(var(--nav-h)+var(--addbar-h)+var(--safe-b)+16px)]'
              : 'pb-[calc(var(--nav-h)+var(--safe-b)+16px)]'
          }`}
        >
          <SyncStatusLine className="justify-end" />
          <Suspense fallback={<LoadingState />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      {withAddBar ? (
        <div className="fixed inset-x-0 bottom-[calc(var(--nav-h)+var(--safe-b))] z-10 h-[var(--addbar-h)] border-t border-line bg-bg px-4 py-2.5 lg:hidden">
          <AddExpenseButton block />
        </div>
      ) : null}

      <nav
        aria-label={t('nav.main')}
        className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-line bg-surface pb-[var(--safe-b)] lg:hidden"
      >
        {ITEMS.map(({ to, icon: Icon, key }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex h-[var(--nav-h)] flex-col items-center justify-center gap-0.5 text-xs ${
                isActive ? 'font-medium text-accent' : 'text-muted'
              }`
            }
          >
            <Icon className="size-5" aria-hidden />
            {t(key)}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
