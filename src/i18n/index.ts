import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { Language } from '../data/types'

export const LANGUAGES: readonly Language[] = ['sk', 'en', 'de']
export const LOCALES: Record<Language, string> = { sk: 'sk-SK', en: 'en-IE', de: 'de-DE' }
const STORAGE_KEY = 'budgetapp.language'

type Tree = { [key: string]: string | Tree }
const files = import.meta.glob<Tree>('./locales/*/*.json', { eager: true, import: 'default' })

export function buildResources(): Record<string, Record<string, Tree>> {
  const resources: Record<string, Record<string, Tree>> = {}
  for (const [path, content] of Object.entries(files)) {
    const [, lng, ns] = path.match(/\.\/locales\/(\w+)\/(\w+)\.json$/) ?? []
    if (!lng || !ns) continue
    ;(resources[lng] ??= {})[ns] = content
  }
  return resources
}

export function storedLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && (LANGUAGES as readonly string[]).includes(saved)) return saved as Language
  } catch {
    // storage unavailable
  }
  return 'sk'
}

export function setLanguage(lng: Language): void {
  try {
    localStorage.setItem(STORAGE_KEY, lng)
  } catch {
    // storage unavailable
  }
  document.documentElement.lang = lng
  void i18n.changeLanguage(lng)
}

void i18n.use(initReactI18next).init({
  resources: buildResources(),
  lng: storedLanguage(),
  fallbackLng: 'sk',
  defaultNS: 'common',
  interpolation: { escapeValue: false },
  returnNull: false,
})

export default i18n
