export type Theme = 'system' | 'light' | 'dark'
const KEY = 'budgetapp.theme'
const media = () => window.matchMedia('(prefers-color-scheme: dark)')

export function storedTheme(): Theme {
  try {
    const value = localStorage.getItem(KEY)
    return value === 'light' || value === 'dark' ? value : 'system'
  } catch {
    return 'system'
  }
}

let listener: (() => void) | null = null

export function applyTheme(theme: Theme): void {
  const root = document.documentElement
  const update = () => root.classList.toggle('dark', theme === 'dark' || (theme === 'system' && media().matches))
  if (listener) media().removeEventListener('change', listener)
  listener = theme === 'system' ? update : null
  if (listener) media().addEventListener('change', listener)
  update()
}

export const THEME_EVENT = 'budgetapp:theme'

export function setTheme(theme: Theme): void {
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    // storage unavailable
  }
  applyTheme(theme)
  window.dispatchEvent(new Event(THEME_EVENT))
}

export function nextTheme(theme: Theme): Theme {
  return theme === 'system' ? 'light' : theme === 'light' ? 'dark' : 'system'
}
