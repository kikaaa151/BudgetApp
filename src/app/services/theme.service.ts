import { computed, effect, Injectable, signal } from '@angular/core'
import { applyTheme, nextTheme, setTheme, storedTheme, THEME_EVENT, type Theme } from '../../lib/theme'

export const ACCENTS = ['lime', 'sky', 'coral', 'amber', 'mint'] as const
export type Accent = (typeof ACCENTS)[number]

/** Swatch colours, the same values as `--acc` in styles.css. */
export const ACCENT_COLORS: Record<Accent, string> = {
  lime: '#d4f26a',
  sky: '#8ccbff',
  coral: '#ffa98c',
  amber: '#ffd36e',
  mint: '#86f0c6',
}

/** Page background per resolved theme, used for `<meta name="theme-color">`. */
export const THEME_COLORS = { dark: '#0a1a11', light: '#e9f0df' } as const

const ACCENT_KEY = 'budgetapp.accent'

function storedAccent(): Accent {
  try {
    const value = localStorage.getItem(ACCENT_KEY)
    return (ACCENTS as readonly string[]).includes(value ?? '') ? (value as Accent) : 'lime'
  } catch {
    return 'lime'
  }
}

/**
 * Colour mode (system / light / dark, same storage and `budgetapp:theme` event as lib/theme.ts)
 * and accent colour. Applies `data-theme`, `data-accent` and the `dark` class on <html>.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<Theme>(storedTheme())
  readonly accent = signal<Accent>(storedAccent())
  private readonly systemDark = signal(false)
  readonly resolved = computed<'light' | 'dark'>(() => {
    const theme = this.theme()
    return theme === 'system' ? (this.systemDark() ? 'dark' : 'light') : theme
  })
  readonly next = computed(() => nextTheme(this.theme()))

  constructor() {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    this.systemDark.set(media.matches)
    media.addEventListener('change', (e) => this.systemDark.set(e.matches))
    window.addEventListener(THEME_EVENT, () => this.theme.set(storedTheme()))
    window.addEventListener('storage', (e) => {
      if (e.key === ACCENT_KEY) this.accent.set(storedAccent())
    })
    applyTheme(this.theme())

    effect(() => {
      const root = document.documentElement
      const resolved = this.resolved()
      root.dataset['theme'] = resolved
      root.dataset['accent'] = this.accent()
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[resolved])
    })
  }

  setTheme(theme: Theme): void {
    setTheme(theme)
    this.theme.set(theme)
  }

  cycleTheme(): void {
    this.setTheme(this.next())
  }

  setAccent(accent: Accent): void {
    try {
      localStorage.setItem(ACCENT_KEY, accent)
    } catch {
      // storage unavailable
    }
    this.accent.set(accent)
  }

  cycleAccent(): void {
    this.setAccent(ACCENTS[(ACCENTS.indexOf(this.accent()) + 1) % ACCENTS.length]!)
  }
}
