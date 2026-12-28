import { inject } from '@angular/core'
import { Router, type CanActivateFn } from '@angular/router'
import { isCloudConfigured } from '../lib/supabase'
import { DataStore } from './services/data-store'

/** /start is only for users without a space. */
export const noSpaceGuard: CanActivateFn = () => (inject(DataStore).space() ? inject(Router).parseUrl('/dashboard') : true)

/** Login screens are only for signed-out users of a configured project. */
export const signedOutOnlyGuard: CanActivateFn = () => {
  const router = inject(Router)
  if (!isCloudConfigured) return router.parseUrl('/start')
  if (inject(DataStore).space() === 'cloud') return router.parseUrl('/dashboard')
  return true
}

export const cloudOnlyGuard: CanActivateFn = () => (isCloudConfigured ? true : inject(Router).parseUrl('/start'))

/** Gated routes need a space; the onboarding redirects are reactive and live in GateComponent. */
export const spaceGuard: CanActivateFn = () => (inject(DataStore).space() ? true : inject(Router).parseUrl('/start'))

/** Where the gate should send the user, or null to render the route. */
export function gateRedirect(store: DataStore, onboarding: boolean): string | null {
  if (!store.space()) return '/start'
  if (store.status() !== 'ready' || store.migration()) return null
  const done = store.data().profile?.onboardingDone ?? false
  if (!done && !onboarding) return '/onboarding'
  if (done && onboarding) return '/dashboard'
  return null
}
