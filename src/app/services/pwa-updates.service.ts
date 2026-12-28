import { DestroyRef, inject, Injectable } from '@angular/core'
import { SwUpdate } from '@angular/service-worker'

const HOUR = 60 * 60 * 1000

/** Checks for a new app version on start, hourly and when the app becomes visible; activates it and reloads. */
@Injectable({ providedIn: 'root' })
export class PwaUpdates {
  private readonly updates = inject(SwUpdate)

  constructor() {
    if (!this.updates.isEnabled) return
    const check = () => {
      if (navigator.onLine) void this.updates.checkForUpdate().catch(() => false)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') check()
    }
    const sub = this.updates.versionUpdates.subscribe((event) => {
      if (event.type === 'VERSION_READY') void this.updates.activateUpdate().then(() => document.location.reload())
    })
    const unrecoverable = this.updates.unrecoverable.subscribe(() => document.location.reload())
    const timer = window.setInterval(check, HOUR)
    document.addEventListener('visibilitychange', onVisible)
    check()
    inject(DestroyRef).onDestroy(() => {
      sub.unsubscribe()
      unrecoverable.unsubscribe()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    })
  }
}
