import {
  ErrorHandler,
  inject,
  isDevMode,
  provideAppInitializer,
  provideZonelessChangeDetection,
  type ApplicationConfig,
} from '@angular/core'
import {
  provideRouter,
  withComponentInputBinding,
  withDisabledInitialNavigation,
  withHashLocation,
  withInMemoryScrolling,
  withViewTransitions,
} from '@angular/router'
import { provideServiceWorker } from '@angular/service-worker'
import { routes } from './app.routes'
import { CrashHandler } from './services/crash-handler'
import { PwaUpdates } from './services/pwa-updates.service'
import { ThemeService } from './services/theme.service'

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    { provide: ErrorHandler, useClass: CrashHandler },
    provideRouter(
      routes,
      withHashLocation(),
      withDisabledInitialNavigation(),
      withComponentInputBinding(),
      withViewTransitions({ skipInitialTransition: true }),
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
    ),
    provideServiceWorker('ngsw-worker.js', { enabled: !isDevMode(), registrationStrategy: 'registerWhenStable:30000' }),
    provideAppInitializer(() => {
      inject(ThemeService)
      inject(PwaUpdates)
    }),
  ],
}
