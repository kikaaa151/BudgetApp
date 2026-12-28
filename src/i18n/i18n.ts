import i18next from 'i18next'
import type { Language } from '../data/types'
import deAssistant from './locales/de/assistant.json'
import deAuth from './locales/de/auth.json'
import deBudget from './locales/de/budget.json'
import deCommon from './locales/de/common.json'
import deDashboard from './locales/de/dashboard.json'
import deExpenses from './locales/de/expenses.json'
import deImport from './locales/de/import.json'
import deOnboarding from './locales/de/onboarding.json'
import deSettings from './locales/de/settings.json'
import enAssistant from './locales/en/assistant.json'
import enAuth from './locales/en/auth.json'
import enBudget from './locales/en/budget.json'
import enCommon from './locales/en/common.json'
import enDashboard from './locales/en/dashboard.json'
import enExpenses from './locales/en/expenses.json'
import enImport from './locales/en/import.json'
import enOnboarding from './locales/en/onboarding.json'
import enSettings from './locales/en/settings.json'
import skAssistant from './locales/sk/assistant.json'
import skAuth from './locales/sk/auth.json'
import skBudget from './locales/sk/budget.json'
import skCommon from './locales/sk/common.json'
import skDashboard from './locales/sk/dashboard.json'
import skExpenses from './locales/sk/expenses.json'
import skImport from './locales/sk/import.json'
import skOnboarding from './locales/sk/onboarding.json'
import skSettings from './locales/sk/settings.json'

export const LANGUAGES: readonly Language[] = ['sk', 'en', 'de']
export const LOCALES: Record<Language, string> = { sk: 'sk-SK', en: 'en-IE', de: 'de-DE' }
export const NAMESPACES = ['common', 'auth', 'budget', 'dashboard', 'expenses', 'import', 'onboarding', 'settings', 'assistant'] as const
export type Namespace = (typeof NAMESPACES)[number]
const STORAGE_KEY = 'budgetapp.language'

export const resources = {
  sk: {
    common: skCommon,
    auth: skAuth,
    budget: skBudget,
    dashboard: skDashboard,
    expenses: skExpenses,
    import: skImport,
    onboarding: skOnboarding,
    settings: skSettings,
    assistant: skAssistant,
  },
  en: {
    common: enCommon,
    auth: enAuth,
    budget: enBudget,
    dashboard: enDashboard,
    expenses: enExpenses,
    import: enImport,
    onboarding: enOnboarding,
    settings: enSettings,
    assistant: enAssistant,
  },
  de: {
    common: deCommon,
    auth: deAuth,
    budget: deBudget,
    dashboard: deDashboard,
    expenses: deExpenses,
    import: deImport,
    onboarding: deOnboarding,
    settings: deSettings,
    assistant: deAssistant,
  },
} satisfies Record<Language, Record<Namespace, object>>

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

const i18n = i18next.createInstance()

void i18n.init({
  resources,
  lng: typeof localStorage === 'undefined' ? 'sk' : storedLanguage(),
  fallbackLng: 'sk',
  ns: [...NAMESPACES],
  defaultNS: 'common',
  interpolation: { escapeValue: false },
  returnNull: false,
  initAsync: false,
})

export default i18n
