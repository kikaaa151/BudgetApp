import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { balances, isSpendable } from '../../data/accounts'
import { useData } from '../../data/store'
import { Button } from '../../ui/Button'
import { StatusNote } from '../../ui/primitives'
import { CategoriesEditor } from '../budget/CategoriesEditor'
import { FixedEditor } from '../budget/FixedEditor'
import { DEFAULT_PAYDAY, DEFAULT_SAVINGS_PCT } from '../budget/forms'
import { GoalsEditor } from '../budget/GoalsEditor'
import { useEnsureDefaultCategories } from '../budget/hooks'
import { IncomeEditor } from '../budget/IncomeEditor'
import { ProfilePaydayField } from '../budget/PaydayField'
import { SavingsEditor } from '../budget/SavingsEditor'
import { BalancesStep, type BalancesStepHandle } from './BalancesStep'
import { OPTIONAL, parseStoredStep, SKIPPABLE, STEP_KEY, STEPS, type StepName } from './steps'

function storedStep(): number {
  try {
    return parseStoredStep(localStorage.getItem(STEP_KEY))
  } catch {
    return 0
  }
}

function storeStep(step: number | null): void {
  try {
    const name = step === null ? undefined : STEPS[step]
    if (!name) localStorage.removeItem(STEP_KEY)
    else localStorage.setItem(STEP_KEY, name)
  } catch {
    // storage unavailable
  }
}

type StepError = 'needIncome' | 'draft' | 'save' | null

export default function OnboardingPage() {
  const { t } = useTranslation('onboarding')
  const { data, saveProfile } = useData()
  const navigate = useNavigate()
  const [step, setStep] = useState(storedStep)
  const [pct, setPct] = useState(data.profile?.savingsPct ?? DEFAULT_SAVINGS_PCT)
  const [draft, setDraft] = useState(false)
  const [error, setError] = useState<StepError>(null)
  const [busy, setBusy] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const balancesRef = useRef<BalancesStepHandle>(null)
  const firstRender = useRef(true)
  const profileInit = useRef(false)
  const onDraftChange = useCallback((d: boolean) => setDraft(d), [])

  useEnsureDefaultCategories()

  useEffect(() => {
    if (data.profile || profileInit.current) return
    profileInit.current = true
    saveProfile({ payday: DEFAULT_PAYDAY, savingsPct: DEFAULT_SAVINGS_PCT, onboardingDone: false }).catch(() => {
      profileInit.current = false
    })
  }, [data.profile, saveProfile])

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    window.scrollTo(0, 0)
    headingRef.current?.focus()
  }, [step])

  const goTo = (next: number) => {
    setDraft(false)
    setError(null)
    setStep(next)
    storeStep(next)
  }

  const finish = async () => {
    setBusy(true)
    try {
      await saveProfile({ onboardingDone: true, savingsPct: pct, payday: data.profile?.payday ?? DEFAULT_PAYDAY })
      storeStep(null)
      navigate('/dashboard', { replace: true })
    } catch {
      setError('save')
      setBusy(false)
    }
  }

  const next = async () => {
    if (draft) return setError('draft')
    if (STEPS[step] === 'income' && data.income_sources.length === 0) return setError('needIncome')
    if (STEPS[step] === 'balances' && balancesRef.current) {
      setBusy(true)
      setError(null)
      try {
        const valid = await balancesRef.current.submit()
        setBusy(false)
        if (!valid) return
      } catch {
        setBusy(false)
        return setError('save')
      }
    }
    if (STEPS[step] === 'savings') {
      setBusy(true)
      try {
        await saveProfile({ savingsPct: pct })
      } catch {
        setBusy(false)
        return setError('save')
      }
      setBusy(false)
    }
    if (step === STEPS.length - 1) return finish()
    goTo(step + 1)
  }

  const skip = () => goTo(step + 1)

  const name: StepName = STEPS[step] ?? 'income'
  const savingsBalanceCents = useMemo(() => {
    const all = balances(data)
    return data.accounts.filter((a) => !isSpendable(a)).reduce((sum, a) => sum + (all.get(a.id) ?? a.balanceCents), 0)
  }, [data])
  const last = step === STEPS.length - 1
  const shownError = (error === 'draft' && !draft) || (error === 'needIncome' && data.income_sources.length > 0) ? null : error
  const content: Record<StepName, ReactNode> = {
    income: (
      <>
        <IncomeEditor onDraftChange={onDraftChange} openAddWhenEmpty />
        <div className="mt-6 max-w-xs">
          <ProfilePaydayField />
        </div>
      </>
    ),
    fixed: <FixedEditor onDraftChange={onDraftChange} openAddWhenEmpty />,
    balances: <BalancesStep ref={balancesRef} />,
    savings: <SavingsEditor value={pct} onChange={setPct} />,
    goals: <GoalsEditor onDraftChange={onDraftChange} level={2} reserveSavedDefaultCents={savingsBalanceCents} />,
    categories: <CategoriesEditor onDraftChange={onDraftChange} />,
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[640px] flex-col px-4 pt-8 pb-[calc(24px+var(--safe-b))] lg:pt-16">
      <p className="text-sm text-muted">{t('stepOf', { step: step + 1, total: STEPS.length })}</p>
      <h1 ref={headingRef} tabIndex={-1} className="mt-1 text-lg font-semibold focus-visible:outline-none">
        {t(`steps.${name}.title`)}
      </h1>
      <p className="mt-2 text-muted">{t(`steps.${name}.lead`)}</p>
      {OPTIONAL.has(name) ? <p className="mt-2 text-sm text-muted">{t(`steps.${name}.optional`)}</p> : null}

      <div key={name} className="mt-6">
        {content[name]}
      </div>

      <div className="mt-auto pt-8">
        <div className="grid gap-4 border-t border-line pt-6">
          {last ? <p className="text-sm text-muted">{t('common:start.notAdvice')}</p> : null}
          {shownError ? (
            <div role="alert">
              <StatusNote tone="danger">{shownError === 'save' ? t('common:states.saveError') : t(`errors.${shownError}`)}</StatusNote>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {step > 0 ? (
              <Button onClick={() => goTo(step - 1)} disabled={busy}>
                {t('common:actions.back')}
              </Button>
            ) : null}
            <Button variant="primary" className="flex-1" loading={busy} onClick={() => void next()}>
              {last ? t('finish') : t('common:actions.next')}
            </Button>
          </div>
          {SKIPPABLE.has(name) ? (
            <Button variant="ghost" className="justify-self-start" onClick={skip} disabled={busy}>
              {t('skip')}
            </Button>
          ) : null}
        </div>
      </div>
    </main>
  )
}
