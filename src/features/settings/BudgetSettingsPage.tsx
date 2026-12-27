import { ChevronLeft } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { DEFAULT_WINDFALL_SAVINGS_PCT } from '../../core/windfall'
import { useData } from '../../data/store'
import { Button } from '../../ui/Button'
import { PageTitle, Section, StatusNote } from '../../ui/primitives'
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

function SavingsSection() {
  const { t } = useTranslation('budget')
  const { data, saveProfile } = useData()
  const stored = data.profile?.savingsPct ?? DEFAULT_SAVINGS_PCT
  const storedWindfall = data.profile?.windfallSavingsPct ?? DEFAULT_WINDFALL_SAVINGS_PCT
  const [pct, setPct] = useState(stored)
  const [windfallPct, setWindfallPct] = useState(storedWindfall)
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')

  const change = (value: number) => {
    setPct(value)
    setState('idle')
  }
  const changeWindfall = (value: number) => {
    setWindfallPct(value)
    setState('idle')
  }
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
    <Section title={t('settings.sections.savings')}>
      <SavingsEditor value={pct} onChange={change} />
      <div className="mt-6 border-t border-line pt-6">
        <WindfallSplitField value={windfallPct} onChange={changeWindfall} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="primary" loading={state === 'saving'} disabled={unchanged} onClick={() => void submit()}>
          {t('savings.save')}
        </Button>
        <div aria-live="polite">
          {state === 'saved' && unchanged ? <StatusNote tone="ok">{t('savings.saved')}</StatusNote> : null}
          {state === 'failed' ? <StatusNote tone="danger">{t('common:states.saveError')}</StatusNote> : null}
        </div>
      </div>
    </Section>
  )
}

export default function BudgetSettingsPage() {
  const { t } = useTranslation('budget')
  useEnsureDefaultCategories()

  return (
    <div className="max-w-[720px]">
      <Link to="/settings" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent">
        <ChevronLeft className="size-4" aria-hidden />
        {t('settings.back')}
      </Link>
      <PageTitle>{t('settings.title')}</PageTitle>
      <Section title={t('settings.sections.accounts')}>
        <AccountsEditor />
      </Section>
      <Section title={t('settings.sections.income')}>
        <IncomeEditor />
        <div className="mt-6">
          <ProfilePaydayField />
        </div>
        <IncomeReceipts />
      </Section>
      <Section title={t('settings.sections.fixed')}>
        <FixedEditor />
      </Section>
      <SavingsSection />
      <Section title={t('settings.sections.goals')}>
        <GoalsEditor />
      </Section>
      <Section title={t('settings.sections.categories')}>
        <CategoriesEditor />
      </Section>
    </div>
  )
}
