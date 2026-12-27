import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_WINDFALL_SAVINGS_PCT } from '../../core/windfall'
import { useData } from '../../data/store'
import { useFormat } from '../../lib/format'
import { setTheme, type Theme } from '../../lib/theme'
import { useTheme } from '../../lib/useTheme'
import { Button } from '../../ui/Button'
import { ChoiceGroup } from '../../ui/Field'
import { LanguageSelect } from '../../ui/LanguageSelect'
import { Disclosure } from '../../ui/layout'
import { StatusNote } from '../../ui/primitives'
import { AccountsEditor } from '../budget/AccountsEditor'
import { CategoriesEditor } from '../budget/CategoriesEditor'
import { FixedEditor } from '../budget/FixedEditor'
import { DEFAULT_SAVINGS_PCT } from '../budget/forms'
import { GoalsEditor } from '../budget/GoalsEditor'
import { useEnsureDefaultCategories } from '../budget/hooks'
import { IncomeEditor } from '../budget/IncomeEditor'
import { IncomeReceipts } from '../budget/IncomeReceipts'
import { ProfilePaydayField } from '../budget/PaydayField'
import { SavingsEditor } from '../budget/SavingsEditor'
import { WindfallSplitField } from '../budget/WindfallSplitField'
import { useSettingsOverview } from './overview'
import { SettingsSubpage } from './SettingsLayout'

const THEMES: readonly Theme[] = ['system', 'light', 'dark']

export function AccountsSettingsPage() {
  const { t } = useTranslation('settings')
  const f = useFormat()
  const o = useSettingsOverview()
  return (
    <SettingsSubpage
      title={t('rows.accounts')}
      summary={
        o.balanceCents === null
          ? t('pages.accounts.empty')
          : [
              o.spendableCount ? t('pages.accounts.summary', { count: o.spendableCount, amount: f.signedMoney(o.balanceCents) }) : null,
              o.savingsBalanceCents > 0 ? t('pages.accounts.savingsSummary', { amount: f.money(o.savingsBalanceCents) }) : null,
            ]
              .filter(Boolean)
              .join(' ') || t('pages.accounts.empty')
      }
      howItWorks={[t('pages.accounts.how1'), t('pages.accounts.how2'), t('pages.accounts.how3')]}
    >
      <AccountsEditor />
    </SettingsSubpage>
  )
}

export function IncomeSettingsPage() {
  const { t } = useTranslation('settings')
  const f = useFormat()
  const o = useSettingsOverview()
  return (
    <SettingsSubpage
      title={t('rows.income')}
      summary={o.hasIncome ? t('pages.income.summary', { amount: f.money(o.incomeCents) }) : t('pages.income.empty')}
      howItWorks={[t('pages.income.how1'), t('pages.income.how2'), t('pages.income.how3')]}
    >
      <div className="grid gap-6">
        <IncomeEditor />
        <div className="max-w-xs">
          <ProfilePaydayField />
        </div>
      </div>
      <IncomeReceipts />
    </SettingsSubpage>
  )
}

export function FixedSettingsPage() {
  const { t } = useTranslation('settings')
  const f = useFormat()
  const o = useSettingsOverview()
  const amount = f.money(o.fixedCents)
  return (
    <SettingsSubpage
      title={t('rows.fixed')}
      summary={
        !o.fixedCount
          ? t('pages.fixed.empty')
          : o.unpaidCount
            ? t('pages.fixed.summaryUnpaid', { amount, count: o.unpaidCount })
            : t('pages.fixed.summary', { amount })
      }
      howItWorks={[t('pages.fixed.how1'), t('pages.fixed.how2')]}
    >
      <FixedEditor />
    </SettingsSubpage>
  )
}

export function SavingsSettingsPage() {
  const { t } = useTranslation('settings')
  const { t: tb } = useTranslation('budget')
  const f = useFormat()
  const { data, saveProfile } = useData()
  const o = useSettingsOverview()
  useEnsureDefaultCategories()
  const stored = data.profile?.savingsPct ?? DEFAULT_SAVINGS_PCT
  const storedWindfall = data.profile?.windfallSavingsPct ?? DEFAULT_WINDFALL_SAVINGS_PCT
  const [pct, setPct] = useState(stored)
  const [windfallPct, setWindfallPct] = useState(storedWindfall)
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')

  const unchanged = pct === stored && windfallPct === storedWindfall
  const submit = async () => {
    setState('saving')
    try {
      await saveProfile({ savingsPct: pct, windfallSavingsPct: windfallPct })
      setState('saved')
    } catch {
      setState('failed')
    }
  }

  return (
    <SettingsSubpage
      title={t('rows.savings')}
      summary={
        o.savingsCents === null
          ? t('pages.savings.summaryNoIncome', { pct: f.pct(o.savingsPct) })
          : t('pages.savings.summary', { pct: f.pct(o.savingsPct), amount: f.money(o.savingsCents) })
      }
      howItWorks={[t('pages.savings.how1'), t('pages.savings.how2')]}
    >
      <SavingsEditor
        value={pct}
        onChange={(value) => {
          setPct(value)
          setState('idle')
        }}
      />
      {o.hasIrregular ? (
        <div className="-mt-4">
          <Disclosure summary={t('pages.savings.advanced')}>
            <div className="pt-2">
              <WindfallSplitField
                value={windfallPct}
                onChange={(value) => {
                  setWindfallPct(value)
                  setState('idle')
                }}
              />
            </div>
          </Disclosure>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="primary" loading={state === 'saving'} disabled={unchanged} onClick={() => void submit()}>
          {tb('savings.save')}
        </Button>
        <div aria-live="polite">
          {state === 'saved' && unchanged ? <StatusNote tone="ok">{tb('savings.saved')}</StatusNote> : null}
          {state === 'failed' ? <StatusNote tone="danger">{t('common:states.saveError')}</StatusNote> : null}
        </div>
      </div>
    </SettingsSubpage>
  )
}

export function GoalsSettingsPage() {
  const { t } = useTranslation('settings')
  const f = useFormat()
  const o = useSettingsOverview()
  return (
    <SettingsSubpage
      title={t('rows.goals')}
      summary={
        o.goalCount
          ? t('pages.goals.summary', { saved: f.money(o.goalSavedCents), target: f.money(o.goalTargetCents) })
          : t('pages.goals.empty')
      }
      howItWorks={[t('pages.goals.how1'), t('pages.goals.how2')]}
    >
      <GoalsEditor level={2} />
    </SettingsSubpage>
  )
}

export function CategoriesSettingsPage() {
  const { t } = useTranslation('settings')
  const f = useFormat()
  const o = useSettingsOverview()
  useEnsureDefaultCategories()
  return (
    <SettingsSubpage
      title={t('rows.categories')}
      summary={
        o.spendableCents === null
          ? t('pages.categories.summaryNoIncome', { count: o.categoryCount })
          : t('pages.categories.summary', { count: o.categoryCount, amount: f.money(o.spendableCents) })
      }
      howItWorks={[t('pages.categories.how1'), t('pages.categories.how2')]}
    >
      <CategoriesEditor />
    </SettingsSubpage>
  )
}

export function AppearanceSettingsPage() {
  const { t, i18n } = useTranslation('settings')
  const { saveProfile } = useData()
  const theme = useTheme()
  const [languageError, setLanguageError] = useState(false)

  return (
    <SettingsSubpage
      title={t('rows.appearance')}
      summary={t('pages.appearance.summary', { theme: t(`appearance.${theme}`), language: t(`common:languages.${i18n.language}`) })}
    >
      <div className="grid max-w-md gap-6">
        <ChoiceGroup<Theme>
          legend={t('appearance.theme')}
          name="theme"
          columns={1}
          value={theme}
          options={THEMES.map((value) => ({ value, label: t(`appearance.${value}`) }))}
          onChange={(value) => {
            setTheme(value)
          }}
        />
        <div>
          <LanguageSelect
            onChange={(language) => {
              setLanguageError(false)
              saveProfile({ language }).catch(() => setLanguageError(true))
            }}
          />
          {languageError ? (
            <StatusNote tone="danger" className="mt-2">
              {t('language.saveError')}
            </StatusNote>
          ) : null}
        </div>
      </div>
    </SettingsSubpage>
  )
}
