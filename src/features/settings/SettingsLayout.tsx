import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Disclosure } from '../../ui/layout'

interface SettingsSubpageProps {
  title: ReactNode
  summary: ReactNode
  children: ReactNode
  /** Longer explanation, collapsed under "How it works". One paragraph per item. */
  howItWorks?: ReactNode[]
}

export function SettingsSubpage({ title, summary, children, howItWorks }: SettingsSubpageProps) {
  const { t } = useTranslation('settings')
  return (
    <div className="max-w-[720px]">
      <Link to="/settings" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent">
        <ChevronLeft className="size-4" aria-hidden />
        {t('title')}
      </Link>
      <h1 className="mt-2 text-lg font-semibold">{title}</h1>
      <p className="mt-1" aria-live="polite">
        {summary}
      </p>
      <div className="mt-6 grid gap-8">{children}</div>
      {howItWorks?.length ? (
        <div className="mt-8 border-t border-line pt-2">
          <Disclosure summary={t('howItWorks')}>
            <div className="grid max-w-prose gap-2 text-sm text-muted">
              {howItWorks.map((text, i) => (
                <p key={i}>{text}</p>
              ))}
            </div>
          </Disclosure>
        </div>
      ) : null}
    </div>
  )
}

export function SubSection({ title, children, action }: { title: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-4">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
