import { useSyncExternalStore } from 'react'
import { storedTheme, THEME_EVENT, type Theme } from './theme'

function subscribe(onChange: () => void): () => void {
  window.addEventListener(THEME_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(THEME_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, storedTheme, () => 'system' as Theme)
}
