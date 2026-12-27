import { Monitor, Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { nextTheme, setTheme } from '../lib/theme'
import { useTheme } from '../lib/useTheme'

const ICONS = { system: Monitor, light: Sun, dark: Moon }

export function ThemeToggle({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  const { t } = useTranslation()
  const theme = useTheme()
  const Icon = ICONS[theme]
  const mode = t(`theme.${theme}`)
  const next = t(`theme.${nextTheme(theme)}`)
  return (
    <button
      type="button"
      onClick={() => setTheme(nextTheme(theme))}
      aria-label={t('theme.toggle', { mode, next })}
      title={t('theme.toggle', { mode, next })}
      className={`inline-flex min-h-11 items-center gap-3 rounded-sm text-sm hover:bg-accent-soft ${
        compact ? 'min-w-11 justify-center' : 'w-full px-3 text-left'
      } ${className}`}
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      {compact ? null : (
        <span>
          <span className="block">{t('theme.label')}</span>
          <span className="block text-xs text-muted">{mode}</span>
        </span>
      )}
    </button>
  )
}
