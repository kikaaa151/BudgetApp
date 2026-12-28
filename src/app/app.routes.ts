import type { Routes } from '@angular/router'
import { inject } from '@angular/core'
import { cloudOnlyGuard, noSpaceGuard, signedOutOnlyGuard, spaceGuard } from './guards'
import { DataStore } from './services/data-store'
import { GateComponent } from './shell/gate.component'
import { ShellComponent } from './shell/shell.component'

export const routes: Routes = [
  { path: 'start', canActivate: [noSpaceGuard], loadComponent: () => import('./features/start/start.page') },
  { path: 'privacy', loadComponent: () => import('./features/privacy/privacy.page') },
  { path: 'login', canActivate: [signedOutOnlyGuard], loadComponent: () => import('./features/auth/login.page') },
  { path: 'register', canActivate: [signedOutOnlyGuard], loadComponent: () => import('./features/auth/register.page') },
  { path: 'forgot', canActivate: [signedOutOnlyGuard], loadComponent: () => import('./features/auth/forgot.page') },
  { path: 'reset-password', canActivate: [cloudOnlyGuard], loadComponent: () => import('./features/auth/reset-password.page') },
  {
    path: 'onboarding',
    component: GateComponent,
    canActivate: [spaceGuard],
    data: { onboarding: true },
    children: [{ path: '', loadComponent: () => import('./features/onboarding/onboarding.page') }],
  },
  {
    path: '',
    component: GateComponent,
    canActivate: [spaceGuard],
    children: [
      {
        path: '',
        component: ShellComponent,
        children: [
          { path: 'dashboard', loadComponent: () => import('./features/dashboard/dashboard.page') },
          { path: 'expenses', loadComponent: () => import('./features/expenses/expenses.page') },
          { path: 'expenses/recurring', loadComponent: () => import('./features/expenses/recurring.page') },
          { path: 'expenses/import', loadComponent: () => import('./features/import/import.page') },
          { path: 'assistant', loadComponent: () => import('./features/assistant/assistant.page') },
          { path: 'settings', loadComponent: () => import('./features/settings/settings.page') },
          { path: 'settings/budget', redirectTo: '/settings' },
          { path: 'settings/accounts', loadComponent: () => import('./features/settings/accounts.page') },
          { path: 'settings/income', loadComponent: () => import('./features/settings/income.page') },
          { path: 'settings/fixed', loadComponent: () => import('./features/settings/fixed.page') },
          { path: 'settings/savings', loadComponent: () => import('./features/settings/savings.page') },
          { path: 'settings/goals', loadComponent: () => import('./features/settings/goals.page') },
          { path: 'settings/categories', loadComponent: () => import('./features/settings/categories.page') },
          { path: 'settings/appearance', loadComponent: () => import('./features/settings/appearance.page') },
          { path: 'settings/account', loadComponent: () => import('./features/settings/account.page') },
          { path: 'settings/data', loadComponent: () => import('./features/settings/data.page') },
        ],
      },
    ],
  },
  { path: '**', redirectTo: () => (inject(DataStore).space() ? '/dashboard' : '/start') },
]
