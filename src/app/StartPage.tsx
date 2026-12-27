import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useData } from '../data/store'
import type { SpaceKind } from '../data/repository'
import { isCloudConfigured } from '../lib/supabase'
import { Button, buttonClass } from '../ui/Button'
import { LanguageSelect } from '../ui/LanguageSelect'
import { ThemeToggle } from '../ui/ThemeToggle'
import { StatusNote } from '../ui/primitives'

export function StartPage() {
  const { t } = useTranslation()
  const { start, error } = useData()
  const [busy, setBusy] = useState<SpaceKind | null>(null)

  const go = async (kind: SpaceKind) => {
    setBusy(kind)
    await start(kind)
    setBusy(null)
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col px-4 pt-12 pb-[calc(24px+var(--safe-b))]">
      <h1 className="text-xl font-semibold">{t('start.title')}</h1>
      <p className="mt-3 text-muted">{t('start.lead')}</p>

      <div className="mt-8 grid gap-6">
        <div>
          <Button variant="primary" block loading={busy === 'local'} disabled={busy !== null} onClick={() => void go('local')}>
            {t('start.startLocal')}
          </Button>
          <p className="mt-1 text-sm text-muted">{t('start.startLocalHint')}</p>
        </div>
        <div>
          <Button block loading={busy === 'demo'} disabled={busy !== null} onClick={() => void go('demo')}>
            {t('start.demo')}
          </Button>
          <p className="mt-1 text-sm text-muted">{t('start.demoHint')}</p>
        </div>
        {isCloudConfigured ? (
          <div>
            <div className="grid grid-cols-2 gap-2">
              <Link to="/login" className={`${buttonClass('secondary', true)} text-center`}>
                {t('start.login')}
              </Link>
              <Link to="/register" className={`${buttonClass('secondary', true)} text-center`}>
                {t('start.register')}
              </Link>
            </div>
            <p className="mt-1 text-sm text-muted">{t('start.loginHint')}</p>
          </div>
        ) : null}
        {error ? <StatusNote tone="danger">{t('states.saveError')}</StatusNote> : null}
      </div>

      <div className="mt-auto grid gap-4 border-t border-line pt-6">
        <LanguageSelect />
        <ThemeToggle className="-mx-3" />
        <p className="text-sm text-muted">{t('start.notAdvice')}</p>
        <Link to="/privacy" className="inline-flex min-h-11 items-center text-sm font-medium text-accent">
          {t('start.privacy')}
        </Link>
      </div>
    </main>
  )
}
