import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ThemeToggle } from '../../ui/ThemeToggle'

export function AuthLayout({ title, lead, back, children }: { title: ReactNode; lead?: ReactNode; back?: string; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col px-4 pt-4 pb-[calc(24px+var(--safe-b))] lg:pt-12">
      <div className="flex items-center justify-between">
        {back ? (
          <Link
            to={back}
            className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-sm px-2 text-sm font-medium text-accent hover:bg-accent-soft"
          >
            <ArrowLeft className="size-5" aria-hidden />
            {t('actions.back')}
          </Link>
        ) : (
          <span />
        )}
        <ThemeToggle compact />
      </div>
      <h1 className="mt-4 text-xl font-semibold">{title}</h1>
      {lead ? <p className="mt-2 text-muted">{lead}</p> : null}
      <div className="mt-8">{children}</div>
    </main>
  )
}

/** Text link styled like the app's other inline links, with a 44 px target. */
export function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex min-h-11 items-center text-sm font-medium text-accent underline-offset-4 hover:underline">
      {children}
    </Link>
  )
}
